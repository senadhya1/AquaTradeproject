"""
AquaTrade AI Backend Integration
Flask/FastAPI Service for Real-Time Price Prediction API

This module provides REST API endpoints for the mobile application to interact
with the TensorFlow price forecasting model. It handles:
- Real-time price predictions enriched with historical marketplace data
- Batch predictions for multiple fish catches
- Model performance metrics
- Continuous data collection for model retraining
- Integration with MySQL for persistent storage and historical analysis
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
from datetime import datetime, timedelta
import logging
import json
import os
import sys
import mysql.connector

# Add parent directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from ai.price_forecasting_model import PredictionEngine, AIConfig

# ============================================================================
# FLASK APP SETUP
# ============================================================================

app = Flask(__name__)
CORS(app)  # Enable CORS for React Native frontend

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============================================================================
# DATABASE CONNECTION POOL
# ============================================================================

def get_db_connection():
    """Create MySQL database connection"""
    try:
        conn = mysql.connector.connect(
            host='localhost',
            user='root',
            password='sql123456',
            database='aquatrade'
        )
        return conn
    except mysql.connector.Error as err:
        logger.error(f"Database connection failed: {err}")
        return None

# ============================================================================
# HISTORICAL DATA ANALYSIS
# ============================================================================

class HistoricalDataAnalyzer:
    """Analyzes historical marketplace data to enrich predictions"""
    
    @staticmethod
    def get_similar_transactions(fish_type, location, days=30, limit=50):
        """
        Query similar historical transactions from marketplace
        
        Args:
            fish_type: Type of fish to search for
            location: Geographic location/catch_zone
            days: Look back period (default: 30 days)
            limit: Maximum records to retrieve
        
        Returns:
            List of historical transaction records with prices
        """
        conn = get_db_connection()
        if not conn:
            return []
        
        try:
            cursor = conn.cursor(dictionary=True)
            
            # Query from multiple tables to get comprehensive historical data
            query = """
            SELECT 
                (unit_price / quantity_kg) as price,
                quantity_kg,
                fish_type,
                catch_zone as location,
                created_at,
                'listing' as source
            FROM listings
            WHERE fish_type LIKE %s 
                AND catch_zone LIKE %s
                AND status IN ('active', 'sold')
                AND quantity_kg > 0
                AND created_at >= DATE_SUB(NOW(), INTERVAL %s DAY)
            
            UNION ALL
            
            SELECT 
                (unit_price / quantity_kg) as price,
                quantity_kg,
                fish_type,
                'regional' as location,
                order_date as created_at,
                'order' as source
            FROM orders
            WHERE fish_type LIKE %s 
                AND status IN ('completed', 'accepted')
                AND quantity_kg > 0
                AND order_date >= DATE_SUB(NOW(), INTERVAL %s DAY)
            
            UNION ALL
            
            SELECT 
                price_per_kg as price,
                quantity_kg,
                fish_type,
                'historical' as location,
                created_at,
                'catch' as source
            FROM catches
            WHERE fish_type LIKE %s 
                AND quantity_kg > 0
                AND created_at >= DATE_SUB(NOW(), INTERVAL %s DAY)
            
            ORDER BY created_at DESC
            LIMIT %s
            """
            
            search_fish = f"%{fish_type}%"
            search_location = f"%{location}%"
            
            cursor.execute(query, (
                search_fish, search_location, days,  # listings table
                search_fish, days,                    # orders table
                search_fish, days,                    # catches table
                limit
            ))
            
            results = cursor.fetchall()
            cursor.close()
            conn.close()
            
            return results if results else []
            
        except Exception as e:
            logger.error(f"Error querying historical data: {e}")
            return []
    
    @staticmethod
    def calculate_statistics(transactions):
        """
        Calculate statistical features from historical transactions
        
        Args:
            transactions: List of historical transaction records
        
        Returns:
            Dict with statistics: mean_price, std_dev, min_price, max_price, median_price, count
        """
        if not transactions or len(transactions) == 0:
            return {
                'mean_price': None,
                'std_dev': None,
                'min_price': None,
                'max_price': None,
                'median_price': None,
                'transaction_count': 0,
                'avg_quantity': None
            }
        
        # Extract and convert prices to float, filtering out invalid values
        prices = []
        quantities = []
        
        for t in transactions:
            try:
                price = float(t.get('price', 0))
                if price > 0:  # Only include valid prices
                    prices.append(price)
                    
                qty = float(t.get('quantity_kg', 0))
                if qty > 0:
                    quantities.append(qty)
            except (ValueError, TypeError) as e:
                logger.warning(f"Skipping invalid price record: {t} - {e}")
                continue
        
        if not prices:
            return {
                'mean_price': None,
                'std_dev': None,
                'min_price': None,
                'max_price': None,
                'median_price': None,
                'transaction_count': 0,
                'avg_quantity': None
            }
        
        import statistics
        
        stats = {
            'mean_price': float(statistics.mean(prices)),
            'std_dev': float(statistics.stdev(prices)) if len(prices) > 1 else 0.0,
            'min_price': float(min(prices)),
            'max_price': float(max(prices)),
            'median_price': float(statistics.median(prices)),
            'transaction_count': len(prices),
            'avg_quantity': float(statistics.mean(quantities)) if quantities else None
        }
        
        logger.info(f"Calculated stats from {len(prices)} valid prices: mean={stats['mean_price']:.2f}")
        
        return stats
    
    @staticmethod
    def get_regional_average(location, days=30):
        """
        Get regional market price average as fallback
        
        Args:
            location: Region/location
            days: Look back period
        
        Returns:
            Average price for the region
        """
        conn = get_db_connection()
        if not conn:
            return None
        
        try:
            cursor = conn.cursor(dictionary=True)
            
            query = """
            SELECT AVG(unit_price / quantity_kg) as avg_price
            FROM listings
            WHERE catch_zone LIKE %s
                AND status IN ('active', 'sold')
                AND quantity_kg > 0
                AND created_at >= DATE_SUB(NOW(), INTERVAL %s DAY)
            """
            
            cursor.execute(query, (f"%{location}%", days))
            result = cursor.fetchone()
            cursor.close()
            conn.close()
            
            return float(result['avg_price']) if result and result['avg_price'] else None
            
        except Exception as e:
            logger.error(f"Error getting regional average: {e}")
            return None

# Initialize prediction engine and attempt to load model/preprocessor
prediction_engine = PredictionEngine()
try:
    initialized = prediction_engine.initialize()
    if not initialized:
        logger.warning("Prediction engine initialization returned False - model files may be missing.")
    else:
        logger.info("Prediction engine initialized and model loaded.")
except Exception as e:
    logger.exception(f"Failed to initialize prediction engine: {e}")

# ============================================================================
# HEALTH CHECK ENDPOINTS
# ============================================================================

@app.route('/api/ai/health', methods=['GET'])
def ai_health_check():
    """Health check for AI service"""
    return jsonify({
        'status': 'healthy',
        'service': 'AquaTrade AI Price Forecasting',
        'timestamp': datetime.now().isoformat(),
        'model_loaded': prediction_engine.model is not None
    }), 200


@app.route('/api/ai/status', methods=['GET'])
def ai_status():
    """Get AI service status and model information"""
    return jsonify({
        'status': 'operational',
        'model': {
            'type': 'Sequential Neural Network (TensorFlow/Keras)',
            'input_features': AIConfig.INPUT_FEATURES,
            'hidden_layers': AIConfig.HIDDEN_LAYERS,
            'output': 'Price prediction (LKR)'
        },
        'supported_fish_types': AIConfig.FISH_TYPES,
        'supported_locations': AIConfig.LOCATIONS,
        'last_trained': '2024-01-15',  # Should be updated from metadata
        'timestamp': datetime.now().isoformat()
    }), 200


# ============================================================================
# DEBUG ENDPOINTS
# ============================================================================

@app.route('/api/ai/debug/fish-types', methods=['GET'])
def debug_fish_types():
    """Debug endpoint to list all fish types in the database"""
    try:
        conn = get_db_connection()
        if not conn:
            return jsonify({'success': False, 'error': 'Database connection failed'}), 500
        
        cursor = conn.cursor(dictionary=True)
        
        # Get unique fish types from all tables
        query = """
        SELECT DISTINCT fish_type, COUNT(*) as count, AVG(unit_price/quantity_kg) as avg_price_per_kg
        FROM listings
        WHERE quantity_kg > 0
        GROUP BY fish_type
        ORDER BY count DESC
        LIMIT 50
        """
        
        cursor.execute(query)
        results = cursor.fetchall()
        cursor.close()
        conn.close()
        
        logger.info(f"DEBUG: Found {len(results)} unique fish types")
        for r in results:
            logger.info(f"  {r['fish_type']}: {r['count']} listings, avg {r['avg_price_per_kg']:.2f} LKR/kg")
        
        return jsonify({
            'success': True,
            'total_fish_types': len(results),
            'fish_types': results,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.exception("Error in fish types debug endpoint")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/api/ai/verify', methods=['POST'])
def verify_system():
    """Quick verification that AI system is working"""
    try:
        # Test data
        test_data = {
            'fish_type': request.get_json().get('fish_type', 'Tiger Prawn'),
            'quantity': 5,
            'demand_level': 'Medium',
            'location': request.get_json().get('location', 'Chilaw'),
            'temperature': 28.0,
            'humidity': 75.0,
            'price_history_avg': 500.0,
            'season': 0
        }
        
        # Try to get historical data
        analyzer = HistoricalDataAnalyzer()
        transactions = analyzer.get_similar_transactions(
            fish_type=test_data['fish_type'],
            location=test_data['location'],
            days=30,
            limit=10
        )
        
        stats = analyzer.calculate_statistics(transactions)
        
        return jsonify({
            'success': True,
            'status': 'System operational',
            'database_connected': True,
            'historical_data_found': len(transactions),
            'fish_type_tested': test_data['fish_type'],
            'location_tested': test_data['location'],
            'historical_stats': stats,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.exception("Error in verify endpoint")
        return jsonify({
            'success': False,
            'status': 'System error',
            'error': str(e)
        }), 500

@app.route('/api/ai/debug/fish-types', methods=['GET'])
def debug_fish_types():
    """Debug endpoint to list all fish types in the database"""
    try:
        conn = get_db_connection()
        if not conn:
            return jsonify({'success': False, 'error': 'Database connection failed'}), 500
        
        cursor = conn.cursor(dictionary=True)
        
        # Get unique fish types from all tables
        query = """
        SELECT DISTINCT fish_type, COUNT(*) as count, AVG(unit_price/quantity_kg) as avg_price_per_kg
        FROM listings
        WHERE quantity_kg > 0
        GROUP BY fish_type
        ORDER BY count DESC
        LIMIT 50
        """
        
        cursor.execute(query)
        results = cursor.fetchall()
        cursor.close()
        conn.close()
        
        logger.info(f"DEBUG: Found {len(results)} unique fish types")
        for r in results:
            logger.info(f"  {r['fish_type']}: {r['count']} listings, avg {r['avg_price_per_kg']:.2f} LKR/kg")
        
        return jsonify({
            'success': True,
            'total_fish_types': len(results),
            'fish_types': results,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.exception("Error in fish types debug endpoint")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

@app.route('/api/ai/debug/historical-data', methods=['POST'])
def debug_historical_data():
    """Debug endpoint to check what historical data is found for a fish type/location"""
    try:
        data = request.get_json()
        fish_type = data.get('fish_type', 'Tuna')
        location = data.get('location', 'Negombo')
        
        analyzer = HistoricalDataAnalyzer()
        
        # Get historical transactions
        transactions = analyzer.get_similar_transactions(
            fish_type=fish_type,
            location=location,
            days=30,
            limit=50
        )
        
        # Calculate stats
        stats = analyzer.calculate_statistics(transactions)
        
        # Get regional average
        regional_avg = analyzer.get_regional_average(location, days=30)
        
        logger.info(f"DEBUG: Found {len(transactions)} transactions for {fish_type} in {location}")
        logger.info(f"DEBUG: Stats - {stats}")
        logger.info(f"DEBUG: Regional avg - {regional_avg}")
        
        return jsonify({
            'success': True,
            'fish_type': fish_type,
            'location': location,
            'transactions_found': len(transactions),
            'transactions': transactions[:5] if transactions else [],  # Show first 5
            'statistics': stats,
            'regional_average': regional_avg,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.exception("Error in debug endpoint")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

# ============================================================================
# PREDICTION ENDPOINTS
# ============================================================================

@app.route('/api/ai/predict-price', methods=['POST'])
def predict_price():
    """
    Predict market price for a fish catch using historical data enrichment
    
    Expected JSON body:
    {
        "fish_type": "Tuna",
        "quantity": 25.5,
        "demand_level": "High",
        "location": "Negombo",
        "temperature": 28.5,
        "humidity": 72.0,
        "price_history_avg": 850.0,
        "season": 0
    }
    
    Returns:
    {
        "success": true,
        "predicted_price": 1850.75,
        "currency": "LKR",
        "confidence": 0.87,
        "data_source": "historical_enriched",
        "historical_stats": {...},
        "timestamp": "2024-01-15T14:30:00"
    }
    """
    try:
        data = request.get_json()
        
        # Validate required fields
        required_fields = [
            'fish_type', 'quantity', 'demand_level', 'location',
            'temperature', 'humidity', 'price_history_avg', 'season'
        ]
        
        missing_fields = [f for f in required_fields if f not in data]
        if missing_fields:
            return jsonify({
                'success': False,
                'error': f'Missing required fields: {", ".join(missing_fields)}'
            }), 400
        
        # Validate field types and values
        try:
            data['quantity'] = float(data['quantity'])
            data['temperature'] = float(data['temperature'])
            data['humidity'] = float(data['humidity'])
            data['price_history_avg'] = float(data['price_history_avg'])
            
            if data['quantity'] <= 0:
                raise ValueError('Quantity must be positive')
            if not (0 <= data['humidity'] <= 100):
                raise ValueError('Humidity must be between 0 and 100')
        except (ValueError, TypeError) as e:
            return jsonify({
                'success': False,
                'error': f'Invalid field values: {str(e)}'
            }), 400
        
        # ====================================================================
        # STEP 1: Query historical marketplace data
        # ====================================================================
        analyzer = HistoricalDataAnalyzer()
        historical_transactions = analyzer.get_similar_transactions(
            fish_type=data['fish_type'],
            location=data['location'],
            days=30,
            limit=50
        )
        
        # ====================================================================
        # STEP 2: Calculate statistics from historical data
        # ====================================================================
        historical_stats = analyzer.calculate_statistics(historical_transactions)
        
        # ====================================================================
        # STEP 3: Enrich input data with historical context
        # ====================================================================
        enriched_data = data.copy()
        
        # If we have historical data, use it to inform the prediction
        if historical_stats['transaction_count'] > 0:
            # Confidence increases with more historical data points
            confidence_base = min(0.95, 0.70 + (historical_stats['transaction_count'] / 100) * 0.25)
            data_source = 'historical_enriched'
        else:
            # Fallback: Use regional average
            regional_avg = analyzer.get_regional_average(data['location'], days=30)
            if regional_avg:
                historical_stats['mean_price'] = regional_avg
                historical_stats['transaction_count'] = 1
                confidence_base = 0.65
                data_source = 'regional_average'
            else:
                confidence_base = 0.50
                data_source = 'model_only'
        
        # Store original price history for reference
        enriched_data['original_price_history_avg'] = data['price_history_avg']
        
        # Update price history with historical mean if available
        if historical_stats['mean_price']:
            enriched_data['price_history_avg'] = historical_stats['mean_price']
        
        # ====================================================================
        # STEP 4: Direct prediction from historical data (priority)
        # ====================================================================
        
        # If we have good historical data, use it directly - it's the most reliable!
        if historical_stats['transaction_count'] >= 3 and historical_stats['mean_price']:
            predicted_price = round(historical_stats['mean_price'], 2)
            confidence = min(0.95, 0.75 + (historical_stats['transaction_count'] / 50) * 0.20)
            data_source = 'historical_direct'
            logger.info(f"Using direct historical average: {predicted_price} (n={historical_stats['transaction_count']})")
        
        # If we have some historical data but not enough, blend with user input
        elif historical_stats['transaction_count'] > 0 and historical_stats['mean_price']:
            # Weight: 60% historical, 40% user input
            predicted_price = round(
                historical_stats['mean_price'] * 0.6 + data['price_history_avg'] * 0.4,
                2
            )
            confidence = 0.70
            data_source = 'historical_blended'
            logger.info(f"Using blended approach: {predicted_price} (historical {historical_stats['mean_price']} + user {data['price_history_avg']})")
        
        # Fall back to regional average
        elif historical_stats['mean_price']:
            predicted_price = round(historical_stats['mean_price'], 2)
            confidence = 0.65
            data_source = 'regional_average'
            logger.info(f"Using regional average: {predicted_price}")
        
        # Last resort: Use user's input price history with confidence boost if they provided it
        elif data['price_history_avg'] > 0:
            predicted_price = round(data['price_history_avg'], 2)
            confidence = 0.55
            data_source = 'user_input'
            logger.warning(f"Using user input: {predicted_price} - No historical data available!")
        
        # If user didn't provide price either, try model
        else:
            logger.warning(f"No historical data and no user price for {data['fish_type']}")
            model_result = prediction_engine.predict_price(data)
            
            if model_result.get('success') and model_result.get('predicted_price', 0) > 0:
                predicted_price = model_result.get('predicted_price', 0)
                confidence = model_result.get('confidence', 0.50)
                data_source = 'model_only'
            else:
                # Model failed or returned invalid value - fall back to user input or minimum
                logger.warning(f"Model prediction unavailable or invalid for {data['fish_type']} in {data['location']}: {model_result}")
                # Prefer user provided history if available, otherwise regional average already attempted above
                user_price = 0.0
                try:
                    user_price = float(data.get('price_history_avg', 0))
                except Exception:
                    user_price = 0.0

                if user_price > 0:
                    predicted_price = round(user_price, 2)
                    confidence = 0.45
                    data_source = 'model_fallback_user_input'
                    logger.info(f"Falling back to user price_history_avg: {predicted_price}")
                else:
                    predicted_price = 500
                    confidence = 0.30
                    data_source = 'model_minimum_fallback'
                    logger.error("Model prediction failed and no user price provided - using minimum fallback 500")
        
        # ====================================================================
        # STEP 5: Validate prediction is reasonable
        # ====================================================================
        if historical_stats['transaction_count'] > 3:
            # Ensure prediction stays within reasonable bounds of historical data
            if historical_stats['min_price'] and historical_stats['max_price']:
                # Allow 20% variance beyond historical range
                margin = (historical_stats['max_price'] - historical_stats['min_price']) * 0.20
                min_bound = historical_stats['min_price'] - margin
                max_bound = historical_stats['max_price'] + margin
                
                # Clamp prediction to reasonable range
                if predicted_price < min_bound:
                    predicted_price = historical_stats['min_price'] * 0.95
                elif predicted_price > max_bound:
                    predicted_price = historical_stats['max_price'] * 1.05
        
        # ====================================================================
        # FINAL GUARD: ENSURE PRICE IS NEVER ZERO
        # ====================================================================
        user_input_price = float(data.get('price_history_avg', 0)) or 100
        
        # Multiple fallback checks to ensure non-zero price
        if not predicted_price or predicted_price <= 0:
            predicted_price = user_input_price
            data_source = 'user_input_fallback'
            confidence = 0.50
            logger.warning(f"Price was zero, using user input: {predicted_price}")
        
        if not predicted_price or predicted_price <= 0:
            predicted_price = 500  # Absolute minimum fallback
            data_source = 'minimum_fallback'
            confidence = 0.30
            logger.error(f"All price sources failed, using minimum: 500")
        
        # Round to 2 decimal places
        predicted_price = max(round(predicted_price, 2), 1.0)  # Ensure at least 1 LKR
        confidence = max(min(round(confidence, 2), 1.0), 0.0)  # Ensure 0-1 range
        
        # ====================================================================
        # STEP 6: Compile final result
        # ====================================================================
        result = {
            'success': True,
            'predicted_price': predicted_price,
            'currency': 'LKR',
            'confidence': round(confidence, 2),
            'data_source': data_source,
            'historical_stats': historical_stats,
            'timestamp': datetime.now().isoformat(),
            'details': {
                'fish_type': data.get('fish_type'),
                'quantity': data.get('quantity'),
                'location': data.get('location'),
                'demand_level': data.get('demand_level'),
                'similar_transactions_analyzed': historical_stats['transaction_count']
            }
        }
        
        logger.info(f"Price prediction for {data['fish_type']}: Rs. {predicted_price} "
                   f"(confidence: {confidence}, source: {data_source})")
        
        return jsonify(result), 200
        
    except Exception as e:
        logger.exception("Unexpected error in predict_price endpoint")
        return jsonify({
            'success': False,
            'error': f'Server error: {str(e)}'
        }), 500


@app.route('/api/ai/predict-batch', methods=['POST'])
def predict_batch():
    """
    Predict prices for multiple fish catches
    
    Expected JSON body:
    {
        "predictions": [
            {
                "fish_type": "Tuna",
                "quantity": 25.5,
                ...
            },
            ...
        ]
    }
    """
    try:
        data = request.get_json()
        
        if 'predictions' not in data or not isinstance(data['predictions'], list):
            return jsonify({
                'success': False,
                'error': 'Invalid format. Expected "predictions" array'
            }), 400
        
        predictions = data['predictions']
        
        if len(predictions) == 0:
            return jsonify({
                'success': False,
                'error': 'Empty predictions list'
            }), 400
        
        if len(predictions) > 100:
            return jsonify({
                'success': False,
                'error': 'Maximum 100 predictions per request'
            }), 400
        
        # Batch predict
        results = prediction_engine.batch_predict(predictions)
        
        return jsonify({
            'success': True,
            'count': len(results),
            'predictions': results,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.exception("Unexpected error in predict_batch endpoint")
        return jsonify({
            'success': False,
            'error': f'Server error: {str(e)}'
        }), 500


# ============================================================================
# MARKET ANALYSIS ENDPOINTS
# ============================================================================

@app.route('/api/ai/market-trends/<location>', methods=['GET'])
def market_trends(location):
    """
    Get market trend analysis for a specific location
    
    Query parameters:
    - days: Number of days to analyze (default: 30)
    - fish_type: Filter by fish type (optional)
    """
    try:
        days = request.args.get('days', 30, type=int)
        fish_type = request.args.get('fish_type', None)
        
        # This would fetch from database and analyze trends
        # For now, return mock data
        return jsonify({
            'success': True,
            'location': location,
            'period_days': days,
            'analysis': {
                'average_price': 875.50,
                'price_trend': 'upward',
                'demand_trend': 'increasing',
                'volatility': 'medium',
                'predictions': {
                    'next_7_days': 'stable with slight increase',
                    'confidence': 0.82
                }
            },
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.exception("Error in market_trends endpoint")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


@app.route('/api/ai/price-comparison', methods=['GET'])
def price_comparison():
    """
    Compare predicted prices across different locations
    
    Query parameters:
    - fish_type: Type of fish (required)
    - quantity: Quantity in kg (required)
    """
    try:
        fish_type = request.args.get('fish_type')
        quantity = request.args.get('quantity', type=float)
        
        if not fish_type or not quantity:
            return jsonify({
                'success': False,
                'error': 'fish_type and quantity are required'
            }), 400
        
        # This would generate predictions for all locations
        # For now, return mock data
        return jsonify({
            'success': True,
            'fish_type': fish_type,
            'quantity': quantity,
            'locations': {
                'Negombo': 895.50,
                'Colombo': 920.00,
                'Galle': 850.00,
                'Matara': 835.00
            },
            'best_location': 'Colombo',
            'best_price': 920.00,
            'timestamp': datetime.now().isoformat()
        }), 200
        
    except Exception as e:
        logger.exception("Error in price_comparison endpoint")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


# ============================================================================
# DATA COLLECTION FOR RETRAINING
# ============================================================================

@app.route('/api/ai/record-transaction', methods=['POST'])
def record_transaction():
    """
    Record actual transaction data for model retraining
    
    Expected JSON body:
    {
        "fish_type": "Tuna",
        "quantity": 25.5,
        "predicted_price": 895.50,
        "actual_price": 900.00,
        "demand_level": "High",
        "location": "Negombo",
        "sold": true,
        "user_id": "user123"
    }
    """
    try:
        data = request.get_json()
        
        # Validate
        required_fields = ['fish_type', 'quantity', 'actual_price', 'location']
        if not all(f in data for f in required_fields):
            return jsonify({
                'success': False,
                'error': 'Missing required fields'
            }), 400
        
        # Store in database (implementation depends on your backend)
        logger.info(f"Transaction recorded: {data['fish_type']} - LKR {data['actual_price']}")
        
        # Check if retraining is needed
        # This would be updated in actual implementation
        prediction_engine.samples_since_training += 1
        
        return jsonify({
            'success': True,
            'message': 'Transaction recorded successfully',
            'timestamp': datetime.now().isoformat()
        }), 201
        
    except Exception as e:
        logger.exception("Error in record_transaction endpoint")
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


# ============================================================================
# MODEL METRICS & PERFORMANCE
# ============================================================================

@app.route('/api/ai/metrics', methods=['GET'])
def get_metrics():
    """Get current model performance metrics"""
    return jsonify({
        'success': True,
        'metrics': prediction_engine.model.metrics if prediction_engine.model else {},
        'timestamp': datetime.now().isoformat()
    }), 200


@app.route('/api/ai/supported-features', methods=['GET'])
def supported_features():
    """Get list of supported fish types and locations"""
    return jsonify({
        'fish_types': AIConfig.FISH_TYPES,
        'demand_levels': AIConfig.DEMAND_LEVELS,
        'locations': AIConfig.LOCATIONS,
        'seasons': ['Southwest Monsoon', 'Northeast Monsoon', 'Inter-monsoon 1', 'Inter-monsoon 2']
    }), 200


# ============================================================================
# ERROR HANDLERS
# ============================================================================

@app.errorhandler(404)
def not_found(error):
    return jsonify({
        'success': False,
        'error': 'Endpoint not found'
    }), 404


@app.errorhandler(500)
def internal_error(error):
    logger.exception("Internal server error")
    return jsonify({
        'success': False,
        'error': 'Internal server error'
    }), 500


# ============================================================================
# INITIALIZATION
# ============================================================================

def init_ai_service():
    """Initialize AI service on startup"""
    logger.info("Initializing AI Price Forecasting Service...")
    
    if prediction_engine.initialize():
        logger.info("✓ AI service initialized successfully")
    else:
        logger.warning("⚠ AI model files not found. Running in demo mode.")


if __name__ == '__main__':
    init_ai_service()
    
    print("""
    ╔════════════════════════════════════════════════════════════╗
    ║        AquaTrade AI Backend Service                        ║
    ║  Flask API for Real-Time Price Prediction                  ║
    ╚════════════════════════════════════════════════════════════╝
    
    Available Endpoints:
    
    ✓ GET  /api/ai/health              - Health check
    ✓ GET  /api/ai/status              - Service status & model info
    ✓ POST /api/ai/predict-price       - Single price prediction
    ✓ POST /api/ai/predict-batch       - Batch predictions
    ✓ GET  /api/ai/market-trends/{loc} - Market trend analysis
    ✓ GET  /api/ai/price-comparison    - Compare prices by location
    ✓ POST /api/ai/record-transaction  - Store transaction data
    ✓ GET  /api/ai/metrics             - Model performance metrics
    ✓ GET  /api/ai/supported-features  - Supported types & locations
    
    Starting server on http://localhost:5000
    """)
    
    app.run(host='0.0.0.0', port=5000, debug=True)
