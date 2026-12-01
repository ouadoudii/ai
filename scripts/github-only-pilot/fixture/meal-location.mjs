// A synthetic reproduction of Rhythm's historical location-label regression.
const HOME = 'في المنزل';
const UNKNOWN = 'غير محدد';

export function mealLocationLabel(location = '') {
  return location.trim() || HOME;
}
