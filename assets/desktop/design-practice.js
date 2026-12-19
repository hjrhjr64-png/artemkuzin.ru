import {designGames} from './design-games.js';
import {vectorRound} from './design-vector.js';
import {colorRound} from './design-color.js';
import {layoutRound} from './design-layout.js';
import {codeRound} from './design-code.js';
import {eyeRound} from './design-eye.js';
import {progress,stages,count,groupSize,threshold,passed,examProgress,examMinimum,examSize,examLevels} from './design-progress.js';

const engines={vector:vectorRound,color:colorRound,layout:layoutRound,code:codeRound,eye:eyeRound};
const symbols={
  trophy:'<path d="M7 3h10v5a5 5 0 0 1-10 0V3ZM7 5H3v2a4 4 0 0 0 5 4M17 5h4v2a4 4 0 0 1-5 4M12 13v5M7 21l1-3h8l1 3Z"/>',
  restart:'<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
  arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  check:'<path d="m5 13 4 4 10-10"/>',
  cross:'<path d="m6 6 12 12M6 18 18 6"/>',
  map:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  hint:'<path d="M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9H9Zm1 3.5h4M9 9a3 3 0 0 1 3-3"/>',
  fire:'<path d="M11 2c1 6-7 8-7 13a8 8 0 0 0 16 0c0-3-1-5-3-7 0 3-1.5 4-2.5 4C16 6.5 13 3 11 2Z" fill="currentColor" stroke="none"/>',
  star:'<path fill="currentColor" stroke="none" d="M12 0C14 9 15 10 24 12C15 14 14 15 12 24C10 15 9 14 0 12C9 10 10 9 12 0"/>'
};
const svg=key=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+symbols[key]+'</svg>';
const focus=node=>node.focus({preventScroll:true});
const tool=(key,label)=>`<button type="button" class="dp-${key}" title="${label}" aria-label="${label}">${svg(key)}</button>`;

export function mountPractice(host,id){
  const game=designGames.find(g=>g.id===id);
  if(!game)throw new Error('Неизвестная дизайн-игра');
  const chapters=stages[id.slice(9)];
  const book=progress(id),{state,played,total}=book,{best}=state;
  const exams=examProgress(id);
  const root=document.createElement('section');
  root.className='dp-game '+id;
  root.innerHTML=`
    <div class="dp-hud">
      <button type="button" class="dp-map" title="Все уровни и рекорды" aria-haspopup="dialog">
        ${svg('map')}<span class="dp-round"></span>
      </button>
      <span class="dp-progress" aria-hidden="true">${'<i></i>'.repeat(chapters.length)}</span>
      <span class="dp-floor"></span>
      <span class="dp-run" title="Серия пройденных уровней с результатом от 90"></span>
      <strong class="dp-points"></strong>
      ${tool('hint','Подсказка')}${tool('restart','Переиграть уровень')}
    </div>
    <div class="dp-heading"><h3></h3><p></p></div>
    <div class="dp-board"></div>
    <div class="dp-footer">
      <div class="dp-info" role="status" aria-live="polite"></div>
      <button type="button" class="dp-go"></button>
    </div>`;
  host.append(root);
  const by=key=>root.querySelector('.dp-'+key);
  const board=by('board'),info=by('info'),go=by('go');
  const heading=by('heading').querySelector('h3'),detail=by('heading').querySelector('p');
  let round=state.current,done=false,report=false,check,controller,tip,overlay,opener;
  let exam=null;
  const minimum=()=>exam?examMinimum:threshold(round);
  const examTotal=()=>exam.scores.reduce((a,b)=>a+b,0);
  function paint(){
    root.classList.toggle('dp-taking',!!exam);
    by('round').innerHTML=exam?'Экзамен '+(exam.index+1)+' / '+examSize:`<span>Уровень </span>${round+1} / ${count}`;
    by('map').title=exam?'Результаты и выход из экзамена':'Все уровни и рекорды';
    by('map').ariaLabel=by('map').title+'. '+by('round').textContent;
    by('floor').textContent='От '+minimum();
    by('floor').title='Для зачёта нужно '+minimum()+' из 100';
    by('run').hidden=by('hint').hidden=by('restart').hidden=!!exam;
    const points=exam?examTotal():total(),max=(exam?examSize:count)*100;
    by('points').innerHTML=svg('star')+points+'<small> / '+max+'</small>';
    by('points').ariaLabel='Очки '+points+' из '+max;
    by('run').innerHTML=svg('fire')+state.streak;
    by('run').ariaLabel='Серия '+state.streak;
    [...by('progress').children].forEach((el,i)=>{
      const start=i*groupSize;
      const ratio=exam?Number(exam.scores[i]>=examMinimum):
        best.slice(start,start+groupSize).filter((value,j)=>passed(value,start+j)).length/groupSize;
      el.style.setProperty('--extent',ratio*100+'%');
      el.classList.toggle('dp-active',i===(exam?exam.index:Math.floor(round/groupSize)));
    });
  }
  function finish(points,result){
    if(done||controller.signal.aborted)return;
    done=true;
    controller.abort();
    const score=Number.isFinite(points)?Math.max(0,Math.min(100,Math.round(points))):0;
    const ok=score>=minimum();
    const wasFull=played()===count;
    let prior=null;
    if(exam){
      exam.scores.push(score);
      exam.lastResult=result;
      exam.finished=!ok || exam.scores.length===examSize;
      if(exam.finished)exams.record(exam.scores);
      report=exam.finished;
    }else{
      prior=book.record(round,score);
      report=ok && played()===count && (!wasFull || round===count-1);
    }
    paint();
    root.classList.add('dp-answered');
    root.classList.toggle('dp-short',!ok);
    info.innerHTML=`<strong>${score} / 100 · ${ok?'Зачёт':'нужно '+minimum()}</strong><span></span>`;
    info.lastElementChild.textContent=result;
    if(prior!==null){
      const b=document.createElement('small');
      b.textContent=score>prior?'Новый рекорд!':'Лучший результат — '+prior;
      info.append(b);
    }
    go.innerHTML=report?'Итоги'+svg('arrow'):ok?'Дальше'+svg('arrow'):'Повторить'+svg('restart');
    go.hidden=false;
    go.disabled=false;
    if(!overlay&&root.closest('.os-window')?.classList.contains('front'))focus(go);
    if(host.scrollHeight>host.clientHeight)host.scrollTop=host.scrollHeight;
    if(exam?.finished)show('exam',go);
  }
  function begin(index,initial=false){
    controller?.abort();
    controller=new AbortController();
    const {signal}=controller;
    const listen=(target,type,fn,opts)=>target.addEventListener(type,fn,{...opts,signal});
    round=index;
    if(!initial && !exam)book.select(index);
    done=false; report=false; check=null; tip='';
    host.scrollTop=0;
    root.classList.remove('dp-answered','dp-short');
    board.replaceChildren();
    info.replaceChildren();
    heading.textContent=game.title;
    detail.textContent=game.description;
    go.hidden=true;
    go.disabled=false;
    paint();
    const submit=fn=>{
      check=fn;
      go.hidden=false;
      go.innerHTML='Проверить'+svg('check');
    };
    const first=engines[game.engine]({id,round,board,heading,detail,info,listen,submit,signal,svg,exam:!!exam,
      hint:text=>{if(!exam)tip=text;},finish:(...args)=>{if(!signal.aborted)finish(...args);}});
    const active=document.activeElement;
    if(first && (!initial||active===document.body||active===host.closest('.os-window')||host.contains(active))){
      if(initial){
        first.classList.add('dp-initial');
        const reveal=()=>first.classList.remove('dp-initial');
        listen(first,'keydown',reveal);
        listen(first,'blur',reveal);
      }
      focus(first);
    }
  }

  // Keep the board alive behind the sheet, including a half-finished drawing.
  function dismiss(restore=true){
    if(!overlay)return;
    overlay.remove();overlay=null;
    root.inert=false;
    if(restore)focus(opener);
  }
  function startExam(){
    dismiss(false);
    exam={levels:examLevels(),scores:[],index:0,finished:false};
    begin(exam.levels[0]);
  }
  function returnToMap(){
    dismiss(false);
    if(exam){
      exam=null;
      begin(state.current,true);
    }
    show('map',by('map'));
  }
  function examSheet(body){
    const record=exams.state;
    const ongoing=exam && !exam.finished;
    const last=exam?.scores.at(-1), solved=exam?.scores.filter(n=>n>=examMinimum).length;
    body.innerHTML=`
      <div class="dp-exam-status">${svg('trophy')}<strong>${exam?'Зачёт · '+solved+'/'+examSize:'5 заданий подряд'}</strong>
        ${exam?'<span>'+examTotal()+' / 500</span>':''}
      </div>
      ${exam?`<ol class="dp-results">${exam.levels.map((_,i)=>{
        const n=exam.scores[i];
        return `<li class="${n===undefined?'':n>=examMinimum?'dp-good':'dp-miss'}">
        <small>№ ${i+1}</small><b>${n??'—'}</b></li>`;
      }).join('')}</ol>`:''}
      <p class="dp-exam-note"></p>
      ${exam?'':'<div class="dp-rules">Меньше '+examMinimum+' из 100 за любое задание — конец серии. Прогресс тренировки не изменится.</div>'}
      ${record.attempts?`<p class="dp-record">Рекорд · ${record.solved}/${examSize} заданий · ${record.points}/500<br>Попыток · ${record.attempts} &nbsp; Сдано · ${record.clears}</p>`:''}
      ${!exams.durable?'<p>Результат доступен до закрытия страницы.</p>':''}
      <div class="dp-exam-actions">
        <button type="button" class="dp-back">${ongoing?'Прервать экзамен':'К уровням'}</button>
        <button type="button" class="dp-go">${!exam?'Начать экзамен':ongoing?'Продолжить':'Пройти заново'}${svg('arrow')}</button>
      </div>`;
    const note=body.querySelector('.dp-exam-note');
    note.textContent=!exam
      ? 'Случайные уровни 13–30 по возрастанию сложности. Без подсказок и повторов.'
      : ongoing?'В каждом задании нужно '+examMinimum+' из 100. Если прервать экзамен, придётся начать заново.'
      : last<examMinimum?'Задание '+(exam.index+1)+' · '+last+' из 100. Нужно '+examMinimum+'.'
      :'Все пять заданий сданы!';
    if(exam?.finished && exam.lastResult){
      const feedback=document.createElement('span');
      feedback.textContent=exam.lastResult;
      note.append(feedback);
    }
    body.querySelector('.dp-back').onclick=returnToMap;
    const primary=body.querySelector('.dp-go');
    primary.onclick=ongoing?()=>dismiss():startExam;
    body.after(body.querySelector('.dp-exam-actions'));
    return primary;
  }
  function show(kind,trigger){
    if(overlay || (exam && kind!=='exam'))return;
    const help=kind==='hint',end=kind==='end',testing=kind==='exam';
    opener=trigger;
    const activeStage=Math.floor(round/groupSize);
    const title=testing?(exam?.finished?(exam.scores.at(-1)>=examMinimum?'Экзамен сдан':'Экзамен не сдан'):'Экзамен')
      :help?'Подсказка':end?'Итоги игры':'Уровни';
    const panel=document.createElement('section');
    panel.className='dp-sheet'+(help?' dp-advice':testing?' dp-exam-sheet':'');
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-label',title);
    panel.innerHTML=`<div class="dp-card">
      <div class="dp-bar"><h3>${title}</h3>${tool('cross','Закрыть')}</div>
      <div class="dp-body"></div></div>`;
    const body=panel.querySelector('.dp-body'),close=panel.querySelector('.dp-cross');
    let target=close;
    if(testing){
      target=examSheet(body);
    }else if(help){
      body.innerHTML=`<b>${chapters[activeStage]} · уровень ${round+1}</b><p></p>
        <div class="dp-rules">Здесь нужно набрать от ${minimum()} из 100. Сохраняется лучший результат. За прохождение нескольких уровней подряд с оценкой от 90 растёт серия.</div>
        <button type="button" class="dp-go">К игре${svg('arrow')}</button>`;
      body.querySelector('p').textContent=tip||detail.textContent;
      target=body.querySelector('button');
      target.onclick=()=>dismiss();
    }else{
      const least=best.indexOf(Math.min(...best.map(n=>n??101)));
      const full=played()===count;
      const pick=full?least:book.pending();
      const examButton=document.createElement('button');
      examButton.type='button';
      examButton.className='dp-exam-open';
      examButton.innerHTML=svg('trophy')+'Экзамен';
      examButton.onclick=()=>{dismiss(false);show('exam',by('map'));};
      close.before(examButton);
      const headline=full&&total()===count*100?'Все 30 уровней на 100!':null;
      body.innerHTML=`<div class="dp-stats">
        <b>${svg('star')}${total()} / ${count*100}</b>
        <span>Пройдено <b>${played()}/${count}</b></span>
        <span>Серия <b>${state.streak}</b></span>
        <span>Лучшая серия <b>${state.longest}</b></span>
      </div>
      <p class="dp-legend">${headline||'Под номером — лучший балл. ↻ — повторить уровень.'}</p>
      ${chapters.map((name,i)=>{
        const offset=i*groupSize;
        const row=best.slice(offset,offset+groupSize);
        const doneCount=row.filter((n,j)=>passed(n,offset+j)).length;
        return `<section class="dp-chapter"><h4>${name} <span>${doneCount}/${groupSize} · от ${threshold(offset)}</span></h4>
        <div>${row.map((n,j)=>{
          const idx=offset+j;
          const miss=n!==null&&!passed(n,idx);
          return `<button type="button" data-level="${idx+1}" class="${n===100?'dp-perfect':n===null?'':miss?'dp-miss':'dp-played'}"
            aria-label="Уровень ${idx+1}. Нужно ${threshold(idx)}. ${n===null?'Пока нет результата':'Лучший результат '+n+(miss?'. Повторить':'. Зачёт')}" ${idx===round?'aria-current="step"':''}>
            ${idx+1}<small>${miss?'↻ ':''}${n===null?'—':n}</small></button>`;
        }).join('')}</div></section>`;
      }).join('')}
      <div class="dp-review">
        <span>Попыток · ${state.attempts}<br>Идеально · ${best.filter(n=>n===100).length}</span>
        <button type="button" data-level="${pick+1}" class="dp-go">${headline?'Сначала':(full?'Улучшить ':'К уровню ')+(pick+1)}${svg('arrow')}</button>
      </div>${!book.durable?'<p>Прогресс доступен только до закрытия страницы.</p>':''}`;
      target=end?close:body.querySelector('[aria-current]');
      body.onclick=e=>{
        const choice=e.target.closest('button[data-level]');
        if(!choice)return;
        dismiss(false);
        begin(Number(choice.dataset.level)-1);
      };
      body.onkeydown=e=>{
        const move={ArrowRight:1,ArrowLeft:-1,ArrowUp:-groupSize,ArrowDown:groupSize}[e.key];
        const node=e.target.closest('.dp-chapter button');
        if(!move||!node)return;
        e.preventDefault();
        body.querySelector('.dp-chapter [data-level="'+(Number(node.dataset.level)+move)+'"]')?.focus();
      };
    }
    panel.onclick=e=>{if(e.target===panel||close.contains(e.target))dismiss();};
    panel.onkeydown=e=>{
      if(e.key==='Escape'){
        e.preventDefault();e.stopPropagation();dismiss();
      }else if(e.key==='Tab'){
        const first=panel.querySelector('button'),last=panel.querySelector('.dp-go');
        if(e.shiftKey&&e.target===first){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&e.target===last){e.preventDefault();first.focus();}
      }
    };
    root.inert=true;
    host.scrollTop=0;
    host.append(panel);
    overlay=panel;
    focus(target);
    if(!help && !end && !testing)target.scrollIntoView({block:'nearest'});
  }
  go.onclick=()=>{
    if(!done)check?.();
    else if(report)show(exam?'exam':'end',go);
    else if(exam)begin(exam.levels[++exam.index]);
    else begin(state.current);
  };
  by('restart').onclick=()=>{if(!exam)begin(round);};
  by('map').onclick=()=>show(exam?'exam':'map',by('map'));
  by('hint').onclick=()=>show('hint',by('hint'));
  begin(round,true);
  return {destroy(){controller.abort();dismiss(false);root.remove();}};
}
