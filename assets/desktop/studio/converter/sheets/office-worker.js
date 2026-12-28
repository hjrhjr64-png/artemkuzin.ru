import {read,write,utils} from './vendor/sheetjs.js';

// Never copy macros, hyperlinks, formula definitions or workbook metadata.
// Reading a cached value and writing a new text cell are separate operations.
function readValues({bytes,number,limits}) {
  const book=read(bytes, {
    type:'array',sheets:number-1,bookVBA:false,bookDeps:false,
    cellFormula:false,cellHTML:false,cellStyles:false,cellText:false,
    dense:false,sheetRows:limits.rows+1
  });
  const name=book.SheetNames[number-1],sheet=book.Sheets[name];
  if (!name) throw new Error('В книге листов — '+book.SheetNames.length+'. Проверьте номер листа.');
  if (!sheet?.['!ref']) throw new Error('Не удалось прочитать лист. Проверьте, есть ли данные.');
  const {e}=utils.decode_range(sheet['!fullref'] || sheet['!ref']);
  if (e.r>=limits.rows || e.c>=limits.columns || (e.r+1)*(e.c+1)>limits.cells) throw new Error(limits.error);
  const rows=[];
  let chars=0;
  for (let r=0;r<=e.r;r++) {
    const row=[];
    for (let c=0;c<=e.c;c++) {
      const cell=sheet[utils.encode_cell({r,c})];
      const value=cell?.v ?? '';
      const text=cell?.t==='b' ? (value?'TRUE':'FALSE') : cell?.t==='e' ? utils.format_cell(cell) : String(value);
      if (text.length>32767 || (chars+=text.length)>limits.chars) throw new Error('Слишком много текста в таблице.');
      row.push(text);
    }
    rows.push(row);
  }
  return rows;
}

function exportValues({rows,target}) {
  const book=utils.book_new();
  utils.book_append_sheet(book,utils.aoa_to_sheet(rows),'Лист 1');
  const bytes=write(book,{bookType:target,type:'array',compression:true,bookSST:true});
  const mime={xls:'application/vnd.ms-excel',xlsb:'application/vnd.ms-excel.sheet.binary.macroEnabled.12',
    ods:'application/vnd.oasis.opendocument.spreadsheet',fods:'application/vnd.oasis.opendocument.spreadsheet-flat-xml'};
  return new Blob([bytes],{type:mime[target]});
}

self.onmessage=({data})=>{
  try {
    self.postMessage({output:data.rows ? exportValues(data) : readValues(data)});
  } catch (error) {
    self.postMessage({error:/[а-яё]/i.test(error.message) ? error.message :
      'Не удалось обработать книгу. Проверьте формат и защиту паролем.'});
  }
};
