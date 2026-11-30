/**
 * Reverse-geocodes GPS coordinates using OpenStreetMap Nominatim.
 */
export async function reverseGeocodeCoordinates(latitude, longitude) {
  const response = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
  );
  if (!response.ok) {
    throw new Error('Failed to reverse-geocode coordinates');
  }
  return response.json();
}
