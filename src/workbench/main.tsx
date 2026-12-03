import React from 'react';
import { createRoot } from 'react-dom/client';
import '../ui/styles.css';
import '../ui/skin.css';
import './workbench.css';
import { Workbench } from './Workbench';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Workbench />
  </React.StrictMode>,
);
