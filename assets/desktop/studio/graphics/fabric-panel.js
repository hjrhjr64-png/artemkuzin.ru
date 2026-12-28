import {outputControls} from './photo-panel.js';
export {bindPhotoView, encodePhoto, photoFormats, photoPreview, photoSamples} from './photo-panel.js';
export {render} from './fabric.js';

export const sampleSettings = {tileCount:7};

export function photoControls(slider, select) {
  return '<div class="gx-settings gx-section"><h4>Узор</h4>' +
    slider(['size','Размер ячейки',1]) + slider(['relief','Рельеф']) +
    slider(['light','Направление света',-180,180,'°']) + slider(['mix','Сила эффекта']) + '</div>' +
    outputControls(slider, select);
}
