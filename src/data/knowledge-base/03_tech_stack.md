# Tech Stack

## Frontend and Framework
The frontend is built using Next.js (App Router) and React. Tailwind CSS handles styling, providing a fully responsive and dark-mode compatible UI. We use react-leaflet for the 2D interactive Digital Twin map, and recharts for data visualization dashboards.

## Backend and Cloud
Firebase powers our authentication, Firestore handles real-time database needs, and Firebase Storage stores all image uploads securely.

## AI and Machine Learning
We use Gemini 3.6 Flash and Vision via the @google/genai SDK for explainable AI reasoning. Our SLA prediction relies on an XGBoost model hosted via a Flask API microservice on the backend.