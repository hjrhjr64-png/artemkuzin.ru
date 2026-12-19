import {shelf} from './design-flex.js';
import {mosaic} from './design-grid.js';
import {layers} from './design-layers.js';

const layouts={'practice-flex':shelf,'practice-grid':mosaic,'practice-stack':layers};
export function layoutRound(context){
  return layouts[context.id](context);
}
