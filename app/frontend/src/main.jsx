// ---------------------------------------------------------------------------
// main.jsx - the entry point of the React app.
// It finds the <div id="root"> in index.html and renders <App /> inside it.
// You will rarely touch this file again.
// ---------------------------------------------------------------------------

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  // StrictMode is a development-only helper that warns about unsafe patterns.
  // It is stripped out of the production build.
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
