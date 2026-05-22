/**
 * Diagnostic Script: Check AI Prediction System Status
 * 
 * This script helps diagnose why the AI prediction is returning 0.00
 */

const mysql = require('mysql2');

const db = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: 'sql123456',
  database: 'aquatrade',
});

db.connect((err) => {
  if (err) {
    console.error('❌ Database connection failed:', err.message);
    process.exit(1);
  }
  console.log('✅ Connected to database\n');
  
  runDiagnostics();
});

function runDiagnostics() {
  console.log('🔍 AQUATRADE AI PREDICTION DIAGNOSTIC\n');
  console.log('='.repeat(60));
  
  // Step 1: Check listings table
  console.log('\n[1/5] Checking LISTINGS table...');
  checkListingsTable();
}

function checkListingsTable() {
  const query = `
    SELECT COUNT(*) as total, COUNT(DISTINCT fish_type) as unique_types FROM listings
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      console.error('❌ Error querying listings:', err.message);
      checkOrdersTable();
      return;
    }
    
    console.log(`  • Total listings: ${results[0].total}`);
    console.log(`  • Unique fish types: ${results[0].unique_types}`);
    
    if (results[0].total === 0) {
      console.error('  ⚠️  WARNING: No listings in database!');
      console.error('     Run: node seed-ai-historical-data.js');
    }
    
    checkFishTypes();
  });
}

function checkFishTypes() {
  console.log('\n[2/5] Fish types in database:');
  
  const query = `
    SELECT DISTINCT fish_type, COUNT(*) as count, 
           ROUND(AVG(unit_price / quantity_kg), 2) as avg_price_per_kg,
           MIN(unit_price / quantity_kg) as min_price_per_kg,
           MAX(unit_price / quantity_kg) as max_price_per_kg
    FROM listings
    WHERE quantity_kg > 0
    GROUP BY fish_type
    ORDER BY count DESC
    LIMIT 15
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      console.error('❌ Error querying fish types:', err.message);
      checkTigerPrawn();
      return;
    }
    
    if (results.length === 0) {
      console.error('  ❌ No fish types found!');
    } else {
      console.table(results);
    }
    
    checkTigerPrawn();
  });
}

function checkTigerPrawn() {
  console.log('\n[3/5] Checking TIGER PRAWN specifically (test case):');
  
  const query = `
    SELECT fish_type, quantity_kg, unit_price, 
           ROUND(unit_price / quantity_kg, 2) as price_per_kg,
           catch_zone, created_at
    FROM listings
    WHERE LOWER(fish_type) LIKE '%tiger%' OR LOWER(fish_type) LIKE '%prawn%'
    LIMIT 10
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      console.error('❌ Error querying tiger prawn:', err.message);
      checkLocationData();
      return;
    }
    
    if (results.length === 0) {
      console.warn('  ⚠️  No Tiger Prawn records found');
    } else {
      console.log(`  ✅ Found ${results.length} Tiger Prawn records:`);
      results.forEach(r => {
        console.log(`    • ${r.fish_type} - ${r.quantity_kg}kg @ ${r.unit_price} total = ${r.price_per_kg} LKR/kg (${r.catch_zone})`);
      });
    }
    
    checkLocationData();
  });
}

function checkLocationData() {
  console.log('\n[4/5] Checking CHILAW location data:');
  
  const query = `
    SELECT COUNT(*) as total, COUNT(DISTINCT fish_type) as types,
           ROUND(AVG(unit_price / quantity_kg), 2) as avg_price_per_kg
    FROM listings
    WHERE LOWER(catch_zone) LIKE '%chilaw%'
    AND quantity_kg > 0
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      console.error('❌ Error querying Chilaw data:', err.message);
      testPredictionQuery();
      return;
    }
    
    if (results[0].total === 0) {
      console.warn('  ⚠️  No Chilaw listings found');
    } else {
      console.log(`  ✅ Chilaw listings:`);
      console.log(`     • Total: ${results[0].total}`);
      console.log(`     • Fish types: ${results[0].types}`);
      console.log(`     • Avg price: ${results[0].avg_price_per_kg} LKR/kg`);
    }
    
    testPredictionQuery();
  });
}

function testPredictionQuery() {
  console.log('\n[5/5] Testing prediction query (Tiger Prawn + Chilaw):');
  
  const query = `
    SELECT 
      (unit_price / quantity_kg) as price,
      quantity_kg,
      fish_type,
      catch_zone as location,
      created_at,
      'listing' as source
    FROM listings
    WHERE fish_type LIKE '%Tiger%'
      AND catch_zone LIKE '%Chilaw%'
      AND status IN ('active', 'sold')
      AND quantity_kg > 0
      AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
    ORDER BY created_at DESC
    LIMIT 20
  `;
  
  db.query(query, (err, results) => {
    if (err) {
      console.error('❌ Error running prediction query:', err.message);
      showSummary();
      return;
    }
    
    if (results.length === 0) {
      console.warn('  ⚠️  Prediction query returned NO results');
      console.warn('     This explains why price is 0.00!');
      console.log('\n  💡 Possible causes:');
      console.log('     1. Fish type name mismatch (case/spelling)');
      console.log('     2. Location name mismatch');
      console.log('     3. Data is too old (older than 30 days)');
      console.log('     4. Database was never seeded');
    } else {
      console.log(`  ✅ Found ${results.length} matching records:`);
      console.log(`     Prices range: ${Math.min(...results.map(r => r.price)).toFixed(2)} - ${Math.max(...results.map(r => r.price)).toFixed(2)} LKR/kg`);
      console.log(`     Average: ${(results.reduce((a, b) => a + b.price, 0) / results.length).toFixed(2)} LKR/kg`);
      console.table(results.slice(0, 5));
    }
    
    showSummary();
  });
}

function showSummary() {
  console.log('\n' + '='.repeat(60));
  console.log('📋 DIAGNOSTIC SUMMARY\n');
  
  console.log('If you see 0.00 price in the app:');
  console.log('1. ✅ Check if fish type exactly matches database (check table above)');
  console.log('2. ✅ Check if location exactly matches database');
  console.log('3. ✅ Run seed script: node seed-ai-historical-data.js');
  console.log('4. ✅ Clear React cache: npm start -- --reset-cache');
  console.log('5. ✅ Restart backend: python ai/ai_backend.py');
  
  console.log('\n🔗 Test the API directly:');
  console.log('   POST http://localhost:3001/api/ai/predict-price');
  console.log('   Body:');
  console.log(`   {`);
  console.log(`     "fish_type": "Tiger Prawn",`);
  console.log(`     "quantity": 5,`);
  console.log(`     "demand_level": "Medium",`);
  console.log(`     "location": "Chilaw",`);
  console.log(`     "temperature": 28.5,`);
  console.log(`     "humidity": 72,`);
  console.log(`     "price_history_avg": 500,`);
  console.log(`     "season": 0`);
  console.log(`   }`);
  
  console.log('\n📊 Debug API endpoints (after backend starts):');
  console.log('   GET  http://localhost:3001/api/ai/debug/fish-types');
  console.log('   POST http://localhost:3001/api/ai/debug/historical-data');
  console.log('        Body: {"fish_type": "Tiger Prawn", "location": "Chilaw"}');
  
  console.log('\n='.repeat(60) + '\n');
  
  db.end();
}
