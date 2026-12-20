// Single place for brand assets. Replace src/assets/brand/logo-tile.svg (and the files in public/brand/) to change the logo.
// Favicon and app icons are referenced from index.html and public/manifest.webmanifest.
// The tile is inlined so it also shows while offline.
import logoTile from '../../assets/brand/logo-tile.svg?inline'

export const brand = { name: 'HOPOMO', wordmark: 'Hopomo', logo: logoTile }
