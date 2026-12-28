import {outputControls} from './photo-panel.js';
export {bindPhotoView, encodePhoto, photoFormats, photoPreview, photoSamples} from './photo-panel.js';
export {render} from './glass.js';

export const sampleSettings = {size:78, amount:82};

export function photoControls(slider, select) {
  return '<div class="gx-settings gx-section"><h4>Узор</h4>' +
    slider(['size','Размер узора',1]) + slider(['amount','Искажение']) +
    slider(['angle','Поворот',-180,180,'°']) + '</div>' +
    '<div class="gx-settings gx-section"><h4>Оптика</h4>' +
    slider(['shine','Блики']) + slider(['dispersion','Дисперсия']) +
    slider(['blur','Размытие']) + slider(['mix','Сила эффекта']) + '</div>' +
    outputControls(slider, select);
}
