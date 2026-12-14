import React from 'react';
import ReactDOM from 'react-dom/client';
import { ExtensionProvider } from '../shared/state/ExtensionContext';
import { SidePanelApp } from './SidePanelApp';
import '../styles/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ExtensionProvider>
      <SidePanelApp />
    </ExtensionProvider>
  </React.StrictMode>
);
