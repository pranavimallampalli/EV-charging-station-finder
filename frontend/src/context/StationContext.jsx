import { createContext, useContext } from 'react';

export const StationContext = createContext(null);

export const useStations = () => {
  const context = useContext(StationContext);
  if (!context) {
    throw new Error('useStations must be used within a StationProvider');
  }
  return context;
};
