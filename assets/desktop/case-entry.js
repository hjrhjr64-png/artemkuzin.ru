import './theme.js';
import './optics.js';
import {connectCaseDocument} from './case-document.js';

const back = document.querySelector('.case-page-back');
const currentId = back && new URLSearchParams(back.hash.slice(1)).get('file');
connectCaseDocument(document, undefined, currentId);
