// Weather App V2 - Functional Frontend (SICP + Hickey's simplicity + Clean Code)

// Application state management (immutable data structures)
class AppState {
  constructor(initialState = {}) {
    this._state = {
      user: null,
      currentWeather: null,
      savedLocations: [],
      loading: {
        auth: false,
        search: false,
        locations: false,
      },
      ui: {
        currentTab: 'login',
        showDashboard: false,
      },
      ...initialState,
    };
    this._subscribers = [];
  }

  // Pure state updates (Hickey's immutability)
  setState(updates) {
    const newState = {
      ...this._state,
      ...updates,
    };

    // Deep merge for nested objects
    Object.keys(updates).forEach(key => {
      if (typeof updates[key] === 'object' && updates[key] !== null && !Array.isArray(updates[key])) {
        newState[key] = {
          ...this._state[key],
          ...updates[key],
        };
      }
    });

    this._state = newState;
    this._notifySubscribers();
  }

  getState() {
    return { ...this._state }; // Return immutable copy
  }

  subscribe(callback) {
    this._subscribers.push(callback);
    return () => {
      const index = this._subscribers.indexOf(callback);
      if (index > -1) {
        this._subscribers.splice(index, 1);
      }
    };
  }

  _notifySubscribers() {
    this._subscribers.forEach(callback => callback(this._state));
  }
}

// API client with functional error handling (Result types)
class ApiClient {
  constructor(baseUrl = '') {
    this.baseUrl = baseUrl;
  }

  // Generic request handler with Result pattern
  async request(endpoint, options = {}) {
    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        ...options,
      });

      const data = await response.json();

      if (!response.ok) {
        return {
          success: false,
          error: data.error || { code: 'HTTP_ERROR', message: response.statusText },
        };
      }

      return {
        success: true,
        data: data.data || data,
      };
    } catch (error) {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: error.message,
        },
      };
    }
  }

  // Authentication operations
  async login(username, password) {
    return this.request('/api/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  }

  async register(username, password) {
    return this.request('/api/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
  }

  async logout() {
    return this.request('/api/logout', { method: 'POST' });
  }

  async getCurrentUser() {
    return this.request('/api/user');
  }

  // Weather operations
  async getWeather(location) {
    return this.request(`/api/weather/${encodeURIComponent(location)}`);
  }

  // Location operations
  async saveLocation(name, latitude, longitude) {
    return this.request('/api/locations', {
      method: 'POST',
      body: JSON.stringify({ name, latitude, longitude }),
    });
  }

  async getLocations() {
    return this.request('/api/locations');
  }

  async deleteLocation(id) {
    return this.request(`/api/locations/${id}`, { method: 'DELETE' });
  }

  async getLocationsWeather() {
    return this.request('/api/locations/weather');
  }
}

// Pure UI functions (functional approach)
const UI = {
  // Show/hide elements (pure DOM manipulation)
  show(element) {
    if (element) element.style.display = 'block';
  },

  hide(element) {
    if (element) element.style.display = 'none';
  },

  toggle(element, show) {
    if (!element) return;
    element.style.display = show ? 'block' : 'none';
  },

  // Add/remove CSS classes (functional)
  addClass(element, className) {
    if (element && className) {
      element.classList.add(className);
    }
  },

  removeClass(element, className) {
    if (element && className) {
      element.classList.remove(className);
    }
  },

  toggleClass(element, className, add) {
    if (!element || !className) return;
    if (add) {
      element.classList.add(className);
    } else {
      element.classList.remove(className);
    }
  },

  // Safe element selection
  $(id) {
    return document.getElementById(id);
  },

  // Safe text content setting
  setText(element, text) {
    if (element) {
      element.textContent = String(text || '');
    }
  },

  // Safe attribute setting
  setAttr(element, attr, value) {
    if (element && attr) {
      element.setAttribute(attr, String(value || ''));
    }
  },

  // Form data extraction (pure function)
  getFormData(form) {
    if (!form) return {};
    const formData = new FormData(form);
    const data = {};
    for (const [key, value] of formData.entries()) {
      data[key] = value;
    }
    return data;
  },
};

// Notification system (functional)
const Notifications = {
  container: null,

  init() {
    this.container = UI.$('notifications');
  },

  show(message, type = 'info', duration = 5000) {
    if (!this.container) return;

    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;

    this.container.appendChild(notification);

    // Auto remove
    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, duration);
  },

  success(message, duration) {
    this.show(message, 'success', duration);
  },

  error(message, duration) {
    this.show(message, 'error', duration);
  },

  info(message, duration) {
    this.show(message, 'info', duration);
  },
};

// Weather App V2 - Main Application Class
class WeatherApp {
  constructor() {
    this.state = new AppState();
    this.api = new ApiClient();
    this.elements = {};
    this.unsubscribers = [];
  }

  // Initialize application (composition root)
  async init() {
    this.cacheElements();
    this.bindEvents();
    this.subscribeToStateChanges();
    Notifications.init();

    // Check for existing session
    await this.checkSession();

    // Hide loading screen
    UI.hide(UI.$('loading'));
  }

  // Cache DOM elements (performance optimization)
  cacheElements() {
    this.elements = {
      // Containers
      authContainer: UI.$('authContainer'),
      dashboard: UI.$('dashboard'),
      
      // Auth elements
      loginTab: UI.$('loginTab'),
      registerTab: UI.$('registerTab'),
      loginForm: UI.$('loginForm'),
      registerForm: UI.$('registerForm'),
      
      // Dashboard elements
      userInfo: UI.$('userInfo'),
      logoutBtn: UI.$('logoutBtn'),
      searchForm: UI.$('searchForm'),
      searchInput: UI.$('searchInput'),
      searchBtn: UI.$('searchBtn'),
      
      // Weather display
      weatherDisplay: UI.$('weatherDisplay'),
      weatherLocation: UI.$('weatherLocation'),
      weatherIcon: UI.$('weatherIcon'),
      temperature: UI.$('temperature'),
      weatherCategory: UI.$('weatherCategory'),
      weatherDescription: UI.$('weatherDescription'),
      humidity: UI.$('humidity'),
      windSpeed: UI.$('windSpeed'),
      pressure: UI.$('pressure'),
      saveLocationBtn: UI.$('saveLocationBtn'),
      
      // Locations
      emptyState: UI.$('emptyState'),
      locationsGrid: UI.$('locationsGrid'),
    };
  }

  // Bind event handlers (functional event handling)
  bindEvents() {
    // Tab switching
    this.elements.loginTab?.addEventListener('click', () => this.switchTab('login'));
    this.elements.registerTab?.addEventListener('click', () => this.switchTab('register'));

    // Auth forms
    this.elements.loginForm?.addEventListener('submit', (e) => this.handleLogin(e));
    this.elements.registerForm?.addEventListener('submit', (e) => this.handleRegister(e));

    // Dashboard actions
    this.elements.logoutBtn?.addEventListener('click', () => this.handleLogout());
    this.elements.searchForm?.addEventListener('submit', (e) => this.handleSearch(e));
    this.elements.saveLocationBtn?.addEventListener('click', () => this.handleSaveLocation());
  }

  // State change subscription (reactive UI)
  subscribeToStateChanges() {
    const unsubscribe = this.state.subscribe((state) => this.render(state));
    this.unsubscribers.push(unsubscribe);
  }

  // Check for existing session
  async checkSession() {
    const result = await this.api.getCurrentUser();
    if (result.success) {
      this.state.setState({
        user: result.data,
        ui: { showDashboard: true },
      });
      await this.loadSavedLocations();
    } else {
      this.state.setState({
        ui: { showDashboard: false },
      });
    }
  }

  // Authentication handlers
  switchTab(tab) {
    this.state.setState({
      ui: { currentTab: tab },
    });
  }

  async handleLogin(event) {
    event.preventDefault();
    const formData = UI.getFormData(event.target);

    this.state.setState({
      loading: { auth: true },
    });

    const result = await this.api.login(formData.username, formData.password);

    if (result.success) {
      this.state.setState({
        user: result.data,
        ui: { showDashboard: true },
        loading: { auth: false },
      });
      await this.loadSavedLocations();
      Notifications.success('Welcome back!');
    } else {
      this.state.setState({
        loading: { auth: false },
      });
      Notifications.error(result.error.message);
    }
  }

  async handleRegister(event) {
    event.preventDefault();
    const formData = UI.getFormData(event.target);

    this.state.setState({
      loading: { auth: true },
    });

    const result = await this.api.register(formData.username, formData.password);

    if (result.success) {
      this.state.setState({
        user: result.data,
        ui: { showDashboard: true },
        loading: { auth: false },
      });
      Notifications.success('Account created successfully!');
    } else {
      this.state.setState({
        loading: { auth: false },
      });
      Notifications.error(result.error.message);
    }
  }

  async handleLogout() {
    await this.api.logout();
    this.state.setState({
      user: null,
      currentWeather: null,
      savedLocations: [],
      ui: { showDashboard: false, currentTab: 'login' },
    });
    Notifications.info('Logged out successfully');
  }

  // Weather functionality
  async handleSearch(event) {
    event.preventDefault();
    const formData = UI.getFormData(event.target);
    const location = formData.query?.trim();

    if (!location) {
      Notifications.error('Please enter a location');
      return;
    }

    this.state.setState({
      loading: { search: true },
    });

    const result = await this.api.getWeather(location);

    if (result.success) {
      this.state.setState({
        currentWeather: result.data,
        loading: { search: false },
      });
      Notifications.success('Weather data loaded');
    } else {
      this.state.setState({
        loading: { search: false },
      });
      Notifications.error(result.error.message);
    }
  }

  async handleSaveLocation() {
    const weather = this.state.getState().currentWeather;
    if (!weather) return;

    const result = await this.api.saveLocation(
      weather.location,
      weather.coordinates.latitude,
      weather.coordinates.longitude
    );

    if (result.success) {
      await this.loadSavedLocations();
      Notifications.success('Location saved!');
    } else {
      Notifications.error(result.error.message);
    }
  }

  async loadSavedLocations() {
    this.state.setState({
      loading: { locations: true },
    });

    const locationsResult = await this.api.getLocationsWeather();

    if (locationsResult.success) {
      this.state.setState({
        savedLocations: locationsResult.data.successful,
        loading: { locations: false },
      });

      if (locationsResult.data.failed.length > 0) {
        Notifications.error(`Failed to load weather for ${locationsResult.data.failed.length} locations`);
      }
    } else {
      this.state.setState({
        loading: { locations: false },
      });
    }
  }

  async handleDeleteLocation(locationId) {
    if (!confirm('Are you sure you want to delete this location?')) return;

    const result = await this.api.deleteLocation(locationId);

    if (result.success) {
      await this.loadSavedLocations();
      Notifications.success('Location deleted');
    } else {
      Notifications.error(result.error.message);
    }
  }

  // Render application state (pure UI updates)
  render(state) {
    this.renderAuth(state);
    this.renderDashboard(state);
    this.renderWeather(state);
    this.renderLocations(state);
    this.renderLoading(state);
  }

  renderAuth(state) {
    UI.toggle(this.elements.authContainer, !state.ui.showDashboard);

    // Tab switching
    UI.toggleClass(this.elements.loginTab, 'active', state.ui.currentTab === 'login');
    UI.toggleClass(this.elements.registerTab, 'active', state.ui.currentTab === 'register');
    UI.toggleClass(this.elements.loginForm, 'hidden', state.ui.currentTab !== 'login');
    UI.toggleClass(this.elements.registerForm, 'hidden', state.ui.currentTab !== 'register');
  }

  renderDashboard(state) {
    UI.toggle(this.elements.dashboard, state.ui.showDashboard);

    if (state.user) {
      UI.setText(this.elements.userInfo, `Welcome, ${state.user.username}`);
    }
  }

  renderWeather(state) {
    const weather = state.currentWeather;
    UI.toggle(this.elements.weatherDisplay, !!weather);

    if (weather) {
      UI.setText(this.elements.weatherLocation, weather.location);
      UI.setAttr(this.elements.weatherIcon, 'src', `http://openweathermap.org/img/wn/${weather.icon}@2x.png`);
      UI.setText(this.elements.temperature, weather.temperature);
      UI.setText(this.elements.weatherDescription, weather.description);
      UI.setText(this.elements.humidity, `${weather.humidity}%`);
      UI.setText(this.elements.windSpeed, `${weather.windSpeed} m/s`);
      UI.setText(this.elements.pressure, `${weather.pressure} hPa`);
      
      // Update weather category
      this.elements.weatherCategory.className = `weather-category ${weather.category}`;
      UI.setText(this.elements.weatherCategory, weather.category);
    }
  }

  renderLocations(state) {
    const locations = state.savedLocations;
    UI.toggle(this.elements.emptyState, locations.length === 0);

    if (locations.length > 0) {
      this.elements.locationsGrid.innerHTML = locations.map(location => `
        <div class="location-card" onclick="app.handleLocationClick('${location.location}')">
          <div class="location-actions">
            <button class="delete-btn" onclick="event.stopPropagation(); app.handleDeleteLocation(${location.savedLocationId})">×</button>
          </div>
          <h4>${location.location}</h4>
          <div class="location-temp">${location.temperature}°C</div>
          <div class="location-desc">${location.description}</div>
          <div class="weather-category ${location.category}">${location.category}</div>
        </div>
      `).join('');
    } else {
      this.elements.locationsGrid.innerHTML = '';
    }
  }

  renderLoading(state) {
    UI.toggleClass(this.elements.searchBtn, 'loading', state.loading.search);
  }

  async handleLocationClick(locationName) {
    this.elements.searchInput.value = locationName;
    await this.handleSearch({ preventDefault: () => {} });
  }

  // Cleanup
  destroy() {
    this.unsubscribers.forEach(unsubscribe => unsubscribe());
    this.unsubscribers = [];
  }
}

// Application bootstrap (functional composition)
let app;

document.addEventListener('DOMContentLoaded', async () => {
  try {
    app = new WeatherApp();
    await app.init();
  } catch (error) {
    console.error('Failed to initialize application:', error);
    Notifications.error('Application failed to load');
  }
});

// Expose app globally for debugging and onclick handlers
window.app = app;