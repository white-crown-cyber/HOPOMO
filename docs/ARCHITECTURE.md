# HOPOMO Architecture

## Main principles
1. Keep UI components separate from application logic.
2. Keep the editor isolated as a feature module.
3. Keep shared types and reusable components in dedicated folders.
4. The browser/mobile client owns interactive editing state and local preview.
5. The API owns server-side data, accounts, community resources, and publishing workflows.
6. Never store secrets in frontend code.

## Frontend
`frontend/src/app` contains application setup and routing.
`frontend/src/features` contains product areas such as Home, Snips, Create, Relay, Signature, and Editor.
`frontend/src/shared` contains reusable UI and utilities.

## Backend
`backend/src/modules` contains API modules. Routes should validate input and delegate work to services.

## Editor
The Editor is split into:
- `ui/`: visual components only
- `core/`: project and timeline data models
- `logic/`: commands and editing operations
- `engine/`: preview, effects, audio, and rendering adapters
- `store/`: shared editor state
- `platform/`: browser/mobile capability adapters

Video processing and export are intentionally placeholders. Choose codecs and FFmpeg builds only after reviewing licensing, device support, and performance.
