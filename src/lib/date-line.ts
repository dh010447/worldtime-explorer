// The International Date Line as [longitude, latitude] points, north to south.
// Longitudes run past 180° (191 = 169°W) so the line stays in one piece across the antimeridian.
// It follows the usual map convention: through the Bering Strait between the Diomede islands,
// west of the Aleutians, around Kiribati, and between Samoa/Tokelau/Tonga and American Samoa/Niue.
export const DATE_LINE: [number, number][] = [
  [180, 90],
  [180, 75],
  [191.03, 68],
  [191.03, 65.5],
  [170, 53],
  [180, 48],
  [180, -1.5],
  [195, -1.5],
  [198.5, 5.3],
  [210.5, 5.3],
  [210.5, -12],
  [206, -12],
  [206, -7.5],
  [190, -7.5],
  [190, -10],
  [188.4, -10.3],
  [188.4, -12],
  [188.85, -12.5],
  [188.85, -15],
  [187.5, -15],
  [187.5, -45],
  [180, -51.5],
  [180, -90],
];
