import type { CityViewport } from '../types/company';

export const CITY_VIEWPORTS: CityViewport[] = [
  {
    key: 'Hyderabad',
    label: 'Hyderabad',
    center: [78.38, 17.44],
    zoom: 11,
  },
  {
    key: 'Bengaluru',
    label: 'Bengaluru',
    center: [77.685, 12.933],
    zoom: 12.5,
  },
  {
    key: 'Pune',
    label: 'Pune',
    center: [73.735, 18.587],
    zoom: 12.5,
  },
  {
    key: 'Chennai',
    label: 'Chennai',
    center: [80.245, 12.985],
    zoom: 11.2,
  },
  {
    key: 'NCR',
    label: 'NCR',
    center: [77.18, 28.53],
    zoom: 10.5,
  },
  {
    key: 'Global',
    label: 'Global',
    center: [78.96, 20.59],
    zoom: 4.4,
  },
];

export const INITIAL_VIEWPORT = CITY_VIEWPORTS[0]; // Hyderabad [78.38, 17.44], zoom 11
