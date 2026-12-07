const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

const form = document.getElementById("search-form");
const input = document.getElementById("city-input");
const button = document.getElementById("search-button");
const status = document.getElementById("status");
const weatherContent = document.getElementById("weather-content");

let searchTimer;

const weatherCodes = {
  0: ["Clear", "clear"],
  1: ["Mostly clear", "clear"],
  2: ["Partly cloudy", "cloudy"],
  3: ["Overcast", "cloudy"],
  45: ["Fog", "cloudy"],
  48: ["Icy fog", "cloudy"],
  51: ["Light drizzle", "rain"],
  53: ["Drizzle", "rain"],
  55: ["Heavy drizzle", "rain"],
  56: ["Freezing drizzle", "snow"],
  57: ["Freezing drizzle", "snow"],
  61: ["Light rain", "rain"],
  63: ["Rain", "rain"],
  65: ["Heavy rain", "rain"],
  66: ["Freezing rain", "snow"],
  67: ["Freezing rain", "snow"],
  71: ["Light snow", "snow"],
  73: ["Snow", "snow"],
  75: ["Heavy snow", "snow"],
  77: ["Snow grains", "snow"],
  80: ["Rain showers", "rain"],
  81: ["Rain showers", "rain"],
  82: ["Heavy showers", "rain"],
  85: ["Snow showers", "snow"],
  86: ["Snow showers", "snow"],
  95: ["Thunderstorm", "storm"],
  96: ["Thunderstorm", "storm"],
  99: ["Heavy thunderstorm", "storm"]
};

async function findCity(name) {
  const url = `${GEOCODING_URL}?count=1&name=${encodeURIComponent(name)}`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("The search service is not responding.");
  }

  const data = await response.json();
  if (!data.results || data.results.length === 0) {
    throw new Error("City not found.");
  }

  const city = data.results[0];
  return {
    name: city.name,
    country: city.country || "",
    lat: city.latitude,
    lon: city.longitude
  };
}

async function getWeather(lat, lon) {
  const params = new URLSearchParams({
    latitude: lat,
    longitude: lon,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,precipitation",
    daily: "weather_code,temperature_2m_max,temperature_2m_min",
    forecast_days: "5",
    timezone: "auto"
  });

  const response = await fetch(`${FORECAST_URL}?${params}`);
  if (!response.ok) {
    throw new Error("Could not load the forecast.");
  }

  return response.json();
}

function getWeatherDetails(code) {
  return weatherCodes[code] || ["Unknown", "cloudy"];
}

function formatDate(dateString, options) {
  const date = new Date(`${dateString}T12:00:00`);
  return date.toLocaleDateString(undefined, options);
}

function setStatus(message, type = "") {
  status.textContent = message;
  status.className = `status${type ? ` ${type}` : ""}`;
}

function setLoading(isLoading) {
  button.disabled = isLoading;
  button.textContent = isLoading ? "Searching" : "Search";
  weatherContent.classList.toggle("is-loading", isLoading);
}

function renderWeather(city, weather) {
  const [condition, iconType] = getWeatherDetails(weather.current.weather_code);
  const locationName = city.country ? `${city.name}, ${city.country}` : city.name;
  const currentDate = new Date();

  document.getElementById("city-name").textContent = locationName;
  document.getElementById("current-date").textContent =
    currentDate.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric"
    });
  document.getElementById("current-temperature").replaceChildren(
    document.createTextNode(`${Math.round(weather.current.temperature_2m)} `),
    Object.assign(document.createElement("sup"), { textContent: "\u00b0" })
  );
  document.getElementById("current-condition").textContent = condition;
  document.getElementById("feels-like").textContent =
    `Feels like ${Math.round(weather.current.apparent_temperature)}\u00b0`;
  document.getElementById("humidity").textContent =
    `${weather.current.relative_humidity_2m}%`;
  document.getElementById("wind-speed").textContent =
    `${Math.round(weather.current.wind_speed_10m)} km/h`;
  document.getElementById("precipitation").textContent =
    `${weather.current.precipitation} mm`;

  const currentIcon = document.getElementById("current-icon");
  currentIcon.className = `weather-icon ${iconType}`;

  document.getElementById("forecast-location").textContent = city.name;

  const forecastGrid = document.getElementById("forecast-grid");
  forecastGrid.replaceChildren();

  weather.daily.time.forEach((date, index) => {
    const [dayCondition, dayIconType] = getWeatherDetails(weather.daily.weather_code[index]);
    const card = document.createElement("article");
    card.className = "forecast-card";

    const dateElement = document.createElement("time");
    dateElement.dateTime = date;
    dateElement.textContent =
      index === 0
        ? "Today"
        : formatDate(date, { weekday: "short", month: "short", day: "numeric" });

    const icon = document.createElement("div");
    icon.className = `forecast-icon ${dayIconType}`;
    icon.setAttribute("aria-label", dayCondition);

    const highLow = document.createElement("strong");
    highLow.textContent =
      `${Math.round(weather.daily.temperature_2m_max[index])}\u00b0 / ` +
      `${Math.round(weather.daily.temperature_2m_min[index])}\u00b0`;

    const description = document.createElement("span");
    description.textContent = dayCondition;

    card.append(dateElement, icon, highLow, description);
    forecastGrid.appendChild(card);
  });
}

async function searchCity(rawName) {
  const name = rawName.trim();
  if (!name) {
    setStatus("Type a city name.", "error");
    input.focus();
    return;
  }

  setLoading(true);
  setStatus("Loading...", "loading");

  try {
    if (!navigator.onLine) {
      throw new Error("Network problem. Check your connection.");
    }

    const city = await findCity(name);
    const weather = await getWeather(city.lat, city.lon);
    renderWeather(city, weather);
    localStorage.setItem("weatherly:lastCity", city.name);
    setStatus(`Weather updated for ${city.name}.`);
  } catch (error) {
    const message =
      error instanceof TypeError
        ? "Network problem. Please try again."
        : error.message;
    setStatus(message, "error");
  } finally {
    setLoading(false);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  clearTimeout(searchTimer);
  searchCity(input.value);
});

input.addEventListener("input", () => {
  clearTimeout(searchTimer);
  const value = input.value.trim();
  if (value.length < 3) return;

  searchTimer = setTimeout(() => {
    if (document.activeElement === input && value === input.value.trim()) {
      searchCity(value);
    }
  }, 700);
});

const savedCity = localStorage.getItem("weatherly:lastCity");
if (savedCity) {
  input.value = savedCity;
  searchCity(savedCity);
} else {
  setStatus("Search for a city to see its forecast.");
}
