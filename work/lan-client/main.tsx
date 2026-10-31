import React from 'react';
import {createRoot} from 'react-dom/client';
import Home from '../app/page';
import '../app/globals.css';
import '../app/task-sort.css';
import '../app/task-archive.css';
import '../app/review.css';
const originalFetch=window.fetch.bind(window);
window.fetch=async(...args)=>{
  const response=await originalFetch(...args);
  if(response.status===401){document.getElementById('root')?.replaceChildren();window.location.replace('/login');}
  return response;
};
createRoot(document.getElementById('root')!).render(<Home/>);
