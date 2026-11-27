import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import { StationContext } from './StationContext';

const DEFAULT_FILTERS = {
  search: '',
  city: 'All',
  connector: 'All',
  status: 'All'
};

export const StationProvider = ({ children }) => {
  const [stations, setStations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [backendHealth, setBackendHealth] = useState({
    checked: false,
    online: false,
    databaseConnected: false
  });

  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  // Stale request counter to prevent out-of-order responses from overwriting newer data
  const activeRequestIdRef = useRef(0);

  // Cached stations for offline resilience
  const [cachedStations, setCachedStations] = useState(() => {
    try {
      const stored = localStorage.getItem('chargenear_cached_stations');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const checkHealth = useCallback(async () => {
    try {
      const health = await api.getHealth();
      setBackendHealth({
        checked: true,
        online: health?.success || false,
        databaseConnected: health?.database?.connected || false,
        message: health?.message || health?.error
      });
      return health;
    } catch (err) {
      const fallbackHealth = {
        checked: true,
        online: false,
        databaseConnected: false,
        message: err.message || 'Backend connection failed'
      };
      setBackendHealth(fallbackHealth);
      return fallbackHealth;
    }
  }, []);

  const loadStations = useCallback(async (activeFilters) => {
    const requestId = ++activeRequestIdRef.current;

    try {
      const response = await api.getStations({
        search: activeFilters.search,
        city: activeFilters.city,
        connector: activeFilters.connector,
        status: activeFilters.status
      });

      if (requestId !== activeRequestIdRef.current) return;

      if (response && response.success && Array.isArray(response.data)) {
        setStations(response.data);

        // Update offline cache with fresh records
        if (response.data.length > 0) {
          setCachedStations(response.data);
          try {
            localStorage.setItem(
              'chargenear_cached_stations',
              JSON.stringify(response.data)
            );
            localStorage.setItem(
              'chargenear_cache_timestamp',
              new Date().toISOString()
            );
          } catch (e) {
            console.warn('Unable to cache stations locally', e);
          }
        }
      } else {
        setStations([]);
      }
    } catch (err) {
      if (requestId !== activeRequestIdRef.current) return;
      console.error('Failed to fetch stations:', err);
      setError(err.message || 'Unable to load charging stations from backend.');

      // If offline/server down, fallback to cached stations if available
      try {
        const stored = localStorage.getItem('chargenear_cached_stations');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setStations(parsed);
          }
        }
      } catch {
        // ignore cache read failure
      }
    } finally {
      if (requestId === activeRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  const fetchStations = useCallback(async (customFilters = null) => {
    setLoading(true);
    setError(null);
    const activeFilters = customFilters || filters;
    return loadStations(activeFilters);
  }, [loadStations, filters]);

  // Initial load: health check & station fetch run independently in parallel
  useEffect(() => {
    let ignore = false;

    Promise.resolve().then(() => {
      if (!ignore) {
        checkHealth();
        loadStations(DEFAULT_FILTERS);
      }
    });

    return () => {
      ignore = true;
    };
  }, [checkHealth, loadStations]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value
    }));
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  return (
    <StationContext.Provider
      value={{
        stations,
        loading,
        error,
        filters,
        updateFilter,
        resetFilters,
        fetchStations,
        backendHealth,
        checkHealth,
        cachedStations
      }}
    >
      {children}
    </StationContext.Provider>
  );
};
