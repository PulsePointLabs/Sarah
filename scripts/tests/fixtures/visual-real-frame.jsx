import {reviewMarkedFrame} from '/src/lib/visualMarkedReview.js';
import {base44} from '/src/api/base44Client.js';
import React from 'react';
import {createRoot} from 'react-dom/client';
import VisualEventMarkup from '/src/components/VisualEventMarkup.jsx';
import '/src/index.css';

window.openRealFrame = (input) => {
  const root = createRoot(document.getElementById('root'));
  root.render(<VisualEventMarkup {...input} onReview={input.liveReview?(a,b,c,n)=>reviewMarkedFrame(a,b,c,n,base44.integrations.Core.InvokeLLM):undefined} onClose={()=>root.unmount()}
    onApply={annotation=>{window.appliedFrame=annotation;root.unmount();}}/>);
};
