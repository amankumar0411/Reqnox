import React from 'react';
import ReactDOM from 'react-dom/client';
import { ExtensionProvider } from '../shared/state/ExtensionContext';
import { PopupApp } from './PopupApp';
import '../styles/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ExtensionProvider>
      <PopupApp />
    </ExtensionProvider>
  </React.StrictMode>
);
