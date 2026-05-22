/**
 * Debug weather API response
 */

const OPENWEATHER_API_KEY = 'e4e8ae58b0bae0b5dc2f2bcd8f5c1c9f';
const OPENWEATHER_BASE_URL = 'https://api.openweathermap.org/data/2.5';

const FISHING_ZONES = {
  'Negombo': { lat: 7.2069, lon: 79.8592, region: 'Western' },
};

const debugAPI = async () => {
  console.log('🔍 Debugging OpenWeatherMap API Response\n');

  const zone = 'Negombo';
  const { lat, lon } = FISHING_ZONES[zone];

  const currentWeatherUrl = `${OPENWEATHER_BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${OPENWEATHER_API_KEY}&units=metric`;
  
  console.log(`📡 Fetching from: ${currentWeatherUrl}\n`);

  try {
    const response = await fetch(currentWeatherUrl);
    console.log(`📊 Response Status: ${response.status}`);
    console.log(`📊 Response Headers:`, response.headers);

    const data = await response.json();
    console.log('\n📋 Full API Response:');
    console.log(JSON.stringify(data, null, 2));

  } catch (error) {
    console.error('❌ Error:', error.message);
  }
};

debugAPI();
