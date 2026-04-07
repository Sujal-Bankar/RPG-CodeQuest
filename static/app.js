/* ============================================================
   CODEQUEST — Enhanced app.js
   New features added:
     • Streak / combo multiplier (x1 → x1.5 → x2 → x3)
     • Coin-powered hint system (costs 5 coins per hint)
     • Daily challenge (1 bonus question per calendar day)
     • Per-question countdown timer (30s, toggleable)
     • Keyboard shortcuts (A/B/C/D for MCQ, Enter to submit)
     • Level-up celebration toast + XP bar flash
     • Active-level highlight on world map
     • Question progress counter (X/Y done)
     • Richer toast notifications with icons
   ============================================================ */

// ── AUDIO SYSTEM ──────────────────────────────────────────
const AUDIO = {
  bg:   new Audio(),
  main: new Audio("assets/const.mp3"),
  tracks: { 1:"assets/level1.mp3", 2:"assets/level2.mp3", 3:"assets/level3.mp3" },
  _bgmVolume:0.35, _sfxVolume:0.80,
  _musicEnabled:true, _sfxEnabled:true, _muted:false,
  _sfxVol(){ return (this._muted||!this._sfxEnabled)?0:this._sfxVolume; },
  applyBgmVolume(){
    const v=(this._muted||!this._musicEnabled)?0:this._bgmVolume;
    this.bg.volume=this.main.volume=v;
  },
  _play(notes,type,spacing,peak){
    const vol=this._sfxVol(); if(vol<=0)return;
    try{
      const ctx=new(window.AudioContext||window.webkitAudioContext)();
      notes.forEach((freq,i)=>{
        const osc=ctx.createOscillator(),gain=ctx.createGain();
        osc.connect(gain);gain.connect(ctx.destination);
        osc.type=type;osc.frequency.value=freq;
        const t=ctx.currentTime+i*spacing;
        gain.gain.setValueAtTime(0,t);
        gain.gain.linearRampToValueAtTime(peak*vol,t+0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001,t+spacing*2.2);
        osc.start(t);osc.stop(t+spacing*2.5);
      });
    }catch(e){}
  },
  playCorrect(){ this._play([523,659,784,1047],'triangle',0.12,0.35); },
  playWrong()  { this._play([300,220,150],'sawtooth',0.13,0.30); },
  playWin()    { this._play([523,659,784,1047,1047,1319],'triangle',0.10,0.40); },
  playCombo()  { this._play([880,1047,1319],'triangle',0.08,0.25); },
  playLevelUp(){ this._play([440,554,659,880,1047,1319,1760],'triangle',0.09,0.30); },
  playHint()   { this._play([440,554],'sine',0.12,0.20); },
  playDaily()  { this._play([523,784,1047,1319,1760],'triangle',0.11,0.28); },
};
AUDIO.bg.loop=AUDIO.main.loop=true;
AUDIO.applyBgmVolume();

function playMainMusic(){
  AUDIO.bg.pause();
  AUDIO.main.currentTime=0;
  AUDIO.main.play().catch(()=>{});
}

// ── STATE ──────────────────────────────────────────────────
const state = {
  user:null, levels:[], currentLevel:null,
  streak:0, comboMultiplier:1,
  timerEnabled:true, timerSeconds:30,
  _timerInterval:null, _timerRemaining:0,
  dailyDone:false,
};

const DAILY_KEY="cq_daily_done", STREAK_KEY="cq_streak";

// ── UTILS ──────────────────────────────────────────────────
const $=(s)=>document.querySelector(s);

function toast(msg){
  const box=$('#toast');
  if(!box)return;
  box.textContent=msg;box.style.display='block';
  clearTimeout(window.__toastTimer);
  window.__toastTimer=setTimeout(()=>box.style.display='none',2400);
}

function richToast(icon,title,msg,extra=''){
  const container=$('#toastContainer')||document.body;
  const el=document.createElement('div');
  el.className='t'+(extra?' '+extra:'');
  el.innerHTML=`<div class="i">${icon}</div><div><b>${eh(title)}</b><p>${eh(msg)}</p></div>`;
  container.prepend(el);
  setTimeout(()=>{el.style.opacity='0';el.style.transform='translateY(6px)';},2800);
  setTimeout(()=>el.remove(),3400);
}

function eh(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function api(url,options={}){
  const res=await fetch(url,{headers:{'Content-Type':'application/json'},...options});
  const data=await res.json();
  if(!res.ok)throw new Error(data.message||'Request failed');
  return data;
}

// ── STREAK ─────────────────────────────────────────────────
const COMBO_LEVELS=[
  {threshold:0,multiplier:1,  label:''},
  {threshold:2,multiplier:1.5,label:'🔥 x1.5'},
  {threshold:4,multiplier:2,  label:'⚡ x2'},
  {threshold:7,multiplier:3,  label:'💥 x3'},
];

function getComboLevel(streak){
  let level=COMBO_LEVELS[0];
  for(const cl of COMBO_LEVELS)if(streak>=cl.threshold)level=cl;
  return level;
}

function updateStreakUI(){
  const badge=$('#streakBadge');
  const cl=getComboLevel(state.streak);
  state.comboMultiplier=cl.multiplier;
  if(!badge)return;
  badge.textContent=state.streak>0?`${cl.label||'🗡'} Streak ${state.streak}`:'Streak 0';
  if(state.streak>=2){badge.classList.add('active');setTimeout(()=>badge.classList.remove('active'),500);}
  else badge.classList.remove('active');
  try{localStorage.setItem(STREAK_KEY,state.streak);}catch(e){}
}

function onCorrect(){state.streak++;updateStreakUI();if(getComboLevel(state.streak).multiplier>1)AUDIO.playCombo();}
function onWrong() {state.streak=0;updateStreakUI();}

// ── TIMER ──────────────────────────────────────────────────
function startTimer(onExpire){
  stopTimer();
  if(!state.timerEnabled)return;
  state._timerRemaining=state.timerSeconds;
  updateTimerUI();
  state._timerInterval=setInterval(()=>{
    state._timerRemaining--;
    updateTimerUI();
    if(state._timerRemaining<=0){stopTimer();onExpire();}
  },1000);
}
function stopTimer(){
  clearInterval(state._timerInterval);state._timerInterval=null;
  state._timerRemaining=0;updateTimerUI();
}
function updateTimerUI(){
  const chip=$('#timerChip');if(!chip)return;
  if(!state.timerEnabled||state._timerRemaining<=0){chip.style.display='none';return;}
  chip.style.display='';
  const val=chip.querySelector('.timer-val');if(val)val.textContent=`${state._timerRemaining}s`;
  if(state._timerRemaining<=8)chip.classList.add('urgent');
  else chip.classList.remove('urgent');
}

// ── HINTS ──────────────────────────────────────────────────
const HINT_COST=9;
function buyHint(card,challenge){
  if(!state.user)return;
  if(state.user.coins<HINT_COST){richToast('💸','Not enough coins',`Need ${HINT_COST} coins. You have ${state.user.coins}.`);return;}
  state.user.coins-=HINT_COST;syncTop();AUDIO.playHint();
  const hintRow=card.querySelector('.hint-row');
  if(hintRow){
    hintRow.style.display='flex';
    const ht=hintRow.querySelector('.hint-text');
    if(ht)ht.textContent=challenge.hint||'Think carefully about the core concept…';
  }
  richToast('💡','Hint revealed!',`−${HINT_COST} coins spent.`);
}

// ── DAILY CHALLENGE ────────────────────────────────────────
function todayStr(){return new Date().toISOString().slice(0,10);}
function isDailyDone(){
  if(!state.user?.logged_in) return false;
  try{
    // Check server-stored date from backend
    const serverDate=state.user.daily_challenge_done||"";
    return serverDate===todayStr();
  }catch(e){return false;}
}
function markDailyDone(){
  if(!state.user?.logged_in) return;
  try{
    // Update local state with today's date
    state.user.daily_challenge_done=todayStr();
    localStorage.setItem(DAILY_KEY,todayStr());
    state.dailyDone=true;
    updateDailyBadge();
  }catch(e){}
}
function updateDailyBadge(){const b=$('#dailyBadge');if(b)b.style.display=isDailyDone()?'none':'';}

// Multiple weeks of daily questions for variety
const DAILY_QUESTIONS_WEEKS=[
  // WEEK 1
  [
    {title:'Sunday Sprint',    prompt:"console.log([...'hello'].length);",   type:'predict',answer:'5',     xpBonus:40,coinBonus:50},
    {title:'Monday Mission',   prompt:"console.log(0.1+0.2===0.3);",          type:'predict',answer:'false', xpBonus:40,coinBonus:50},
    {title:'Tuesday Trial',    prompt:'Which creates a unique-value array?',   type:'mcq',options:['Array.unique()','[...new Set(arr)]','arr.dedup()','arr.filter()'],answerIndex:1,xpBonus:40,coinBonus:50},
    {title:'Wednesday War',    prompt:"const f=()=>{};\nconsole.log(typeof f);",type:'predict',answer:'function',xpBonus:45,coinBonus:50},
    {title:'Thursday Thunder', prompt:"console.log(!!null);",                   type:'predict',answer:'false', xpBonus:45,coinBonus:50},
    {title:'Friday Fire',      prompt:'Which loop iterates over object KEYS?',  type:'mcq',options:['for...of','forEach','for...in','while'],answerIndex:2,xpBonus:50,coinBonus:50},
    {title:'Saturday Showdown',prompt:"console.log([1,2,3].reverse()[0]);",     type:'predict',answer:'3',     xpBonus:50,coinBonus:50},
  ],
  // WEEK 2
  [
    {title:'Sunday Sprint',    prompt:"console.log(typeof []);",               type:'predict',answer:'object',xpBonus:40,coinBonus:50},
    {title:'Monday Mission',   prompt:"console.log(Boolean(0));",              type:'predict',answer:'false', xpBonus:40,coinBonus:50},
    {title:'Tuesday Trial',    prompt:'What does .map() return?',              type:'mcq',options:['A number','A new array','undefined','null'],answerIndex:1,xpBonus:40,coinBonus:50},
    {title:'Wednesday War',    prompt:"console.log('5' - 2);",                 type:'predict',answer:'3',     xpBonus:45,coinBonus:50},
    {title:'Thursday Thunder', prompt:"console.log(null == undefined);",       type:'predict',answer:'true',  xpBonus:45,coinBonus:50},
    {title:'Friday Fire',      prompt:'Which keyword creates block scope?',    type:'mcq',options:['var','function','let','function*'],answerIndex:2,xpBonus:50,coinBonus:50},
    {title:'Saturday Showdown',prompt:"console.log('hello'.toUpperCase());",   type:'predict',answer:'HELLO', xpBonus:50,coinBonus:50},
  ],
  // WEEK 3
  [
    {title:'Sunday Sprint',    prompt:"console.log(10 % 3);",                 type:'predict',answer:'1',     xpBonus:40,coinBonus:50},
    {title:'Monday Mission',   prompt:"console.log(!!'');",                    type:'predict',answer:'false', xpBonus:40,coinBonus:50},
    {title:'Tuesday Trial',    prompt:'What does .filter() do?',               type:'mcq',options:['Changes items','Removes items','Returns new array with items that pass test','All of above'],answerIndex:2,xpBonus:40,coinBonus:50},
    {title:'Wednesday War',    prompt:"const x = {a:1}; console.log(x.a);",   type:'predict',answer:'1',     xpBonus:45,coinBonus:50},
    {title:'Thursday Thunder', prompt:"console.log(typeof undefined);",        type:'predict',answer:'undefined',xpBonus:45,coinBonus:50},
    {title:'Friday Fire',      prompt:'Which returns the array length?',       type:'mcq',options:['.size','.length','.count','.width'],answerIndex:1,xpBonus:50,coinBonus:50},
    {title:'Saturday Showdown',prompt:"console.log([1,2,3].join(','));",       type:'predict',answer:'1,2,3', xpBonus:50,coinBonus:50},
  ],
  // WEEK 4
  [
    {title:'Sunday Sprint',    prompt:"console.log(true && false);",          type:'predict',answer:'false', xpBonus:40,coinBonus:50},
    {title:'Monday Mission',   prompt:"console.log(2 ** 3);",                  type:'predict',answer:'8',     xpBonus:40,coinBonus:50},
    {title:'Tuesday Trial',    prompt:'What does .reduce() do?',               type:'mcq',options:['Filters array','Transforms to single value','Maps each item','Sorts array'],answerIndex:1,xpBonus:40,coinBonus:50},
    {title:'Wednesday War',    prompt:"console.log([1,2,3][1]);",              type:'predict',answer:'2',     xpBonus:45,coinBonus:50},
    {title:'Thursday Thunder', prompt:"console.log('3' + 2);",                 type:'predict',answer:'32',    xpBonus:45,coinBonus:50},
    {title:'Friday Fire',      prompt:'Which method removes first item?',      type:'mcq',options:['.pop()','.shift()','.slice()','.splice()'],answerIndex:1,xpBonus:50,coinBonus:50},
    {title:'Saturday Showdown',prompt:"console.log(parseInt('42'));",          type:'predict',answer:'42',    xpBonus:50,coinBonus:50},
  ],
];

// Query bank for random daily questions per user
const DAILY_QUESTION_POOL=[
  {title:'Quick Test 1',    prompt:"console.log([...'hello'].length);",   type:'predict',answer:'5',     xpBonus:40,coinBonus:50},
  {title:'Quick Test 2',    prompt:"console.log(0.1+0.2===0.3);",          type:'predict',answer:'false', xpBonus:40,coinBonus:50},
  {title:'Quick Test 3',    prompt:'Which creates a unique-value array?',   type:'mcq',options:['Array.unique()','[...new Set(arr)]','arr.dedup()','arr.filter()'],answerIndex:1,xpBonus:40,coinBonus:50},
  {title:'Quick Test 4',    prompt:"const f=()=>{};\nconsole.log(typeof f);",type:'predict',answer:'function',xpBonus:45,coinBonus:50},
  {title:'Quick Test 5',    prompt:"console.log(!!null);",                   type:'predict',answer:'false', xpBonus:45,coinBonus:50},
  {title:'Quick Test 6',    prompt:'Which loop iterates over object KEYS?',  type:'mcq',options:['for...of','forEach','for...in','while'],answerIndex:2,xpBonus:50,coinBonus:50},
  {title:'Quick Test 7',    prompt:"console.log([1,2,3].reverse()[0]);",     type:'predict',answer:'3',     xpBonus:50,coinBonus:50},
  {title:'Quick Test 8',    prompt:"console.log(typeof []);",               type:'predict',answer:'object',xpBonus:40,coinBonus:50},
  {title:'Quick Test 9',    prompt:"console.log(Boolean(0));",              type:'predict',answer:'false', xpBonus:40,coinBonus:50},
  {title:'Quick Test 10',   prompt:'What does .map() return?',              type:'mcq',options:['A number','A new array','undefined','null'],answerIndex:1,xpBonus:40,coinBonus:50},
  {title:'Quick Test 11',   prompt:"console.log('5' - 2);",                 type:'predict',answer:'3',     xpBonus:45,coinBonus:50},
  {title:'Quick Test 12',   prompt:"console.log(null == undefined);",       type:'predict',answer:'true',  xpBonus:45,coinBonus:50},
  {title:'Quick Test 13',   prompt:'Which keyword creates block scope?',    type:'mcq',options:['var','function','let','function*'],answerIndex:2,xpBonus:50,coinBonus:50},
  {title:'Quick Test 14',   prompt:"console.log('hello'.toUpperCase());",   type:'predict',answer:'HELLO', xpBonus:50,coinBonus:50},
  {title:'Quick Test 15',   prompt:"console.log(10 % 3);",                 type:'predict',answer:'1',     xpBonus:40,coinBonus:50},
  {title:'Quick Test 16',   prompt:"console.log(!!'');",                    type:'predict',answer:'false', xpBonus:40,coinBonus:50},
  {title:'Quick Test 17',   prompt:'What does .filter() do?',               type:'mcq',options:['Changes items','Removes items','Returns new array with items that pass test','All of above'],answerIndex:2,xpBonus:40,coinBonus:50},
  {title:'Quick Test 18',   prompt:"const x = {a:1}; console.log(x.a);",   type:'predict',answer:'1',     xpBonus:45,coinBonus:50},
  {title:'Quick Test 19',   prompt:"console.log(typeof undefined);",        type:'predict',answer:'undefined',xpBonus:45,coinBonus:50},
  {title:'Quick Test 20',   prompt:'Which returns the array length?',       type:'mcq',options:['.size','.length','.count','.width'],answerIndex:1,xpBonus:50,coinBonus:50},
];

function getDailyQuestion(){
  // Generate seeded random index based on user + today's date
  // This ensures each user gets a consistent question throughout the day
  const now=new Date();
  const dateStr=`${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
  const userId=state.user?.profile?.name||state.user?.email||'guest';
  const seed=userId+dateStr;
  
  // Simple hash function for seeding
  let hash=0;
  for(let i=0;i<seed.length;i++){
    const char=seed.charCodeAt(i);
    hash=((hash<<5)-hash)+char;
    hash=hash&hash; // Convert to 32bit integer
  }
  
  const idx=Math.abs(hash)%DAILY_QUESTION_POOL.length;
  return DAILY_QUESTION_POOL[idx];
}

function openDailyChallenge(){
  if(state.user?.logged_in===false)return;
  const q=getDailyQuestion();
  const modal=document.getElementById('dailyModal');if(!modal)return;
  modal.querySelector('.d-title').textContent=q.title;
  modal.querySelector('.d-sub').textContent=`+${q.xpBonus} XP & +${q.coinBonus} 🪙 on completion!`;
  const area=modal.querySelector('#dailyChallengeArea');area.innerHTML='';
  const card=document.createElement('div');
  card.className='challenge active-challenge';card.style.marginTop='14px';
  let html=`<p style="white-space:pre-wrap;font-family:var(--mono);color:var(--text);font-size:13px;margin-bottom:12px;">${eh(q.prompt)}</p>`;
  if(q.type==='predict'){
    html+=`<div class="input-row"><input class="in daily-ans" placeholder="Your answer…"/><button class="btn primary daily-submit">Submit</button></div>`;
  } else {
    html+=`<div class="mcq">`+q.options.map((o,i)=>
      `<div class="opt daily-opt" data-idx="${i}"><div class="key">${String.fromCharCode(65+i)}</div><div>${eh(o)}</div></div>`
    ).join('')+`</div>`;
  }
  card.innerHTML=html;area.appendChild(card);
  if(q.type==='predict'){
    const btn=card.querySelector('.daily-submit');
    btn.onclick=()=>{
      const val=(card.querySelector('.daily-ans').value||'').trim().toLowerCase();
      handleDailyResult(String(q.answer).trim().toLowerCase()===val,q,modal);
    };
    card.querySelector('.daily-ans').addEventListener('keydown',e=>{if(e.key==='Enter')card.querySelector('.daily-submit').click();});
  } else {
    card.querySelectorAll('.daily-opt').forEach(opt=>{
      opt.onclick=()=>handleDailyResult(Number(opt.dataset.idx)===q.answerIndex,q,modal);
    });
  }
  modal.classList.add('show');
}

async function handleDailyResult(correct,q,modal){
  if(correct){
    AUDIO.playDaily();
    state.user.xp = (state.user.xp || 0) + q.xpBonus;
    state.user.coins = (state.user.coins || 0) + q.coinBonus;
    markDailyDone();
    onCorrect();
    try{
      await api('/api/save-progress', {
        method: 'POST',
        body: JSON.stringify({
          progress: {
            xp: state.user.xp,
            coins: state.user.coins,
            power: state.user.power,
            unlocked_level: state.user.unlocked_level ?? state.user.unlockedLevel,
            completed: state.user.completed || [],
            daily_challenge_done: state.user.daily_challenge_done,
          },
        }),
      });
    }catch(err){
      console.warn('Daily reward save failed', err);
    }
    checkLevelUp();syncTop();modal.classList.remove('show');
    richToast('🌟','Daily Complete!',`+${q.xpBonus} XP  +${q.coinBonus} 🪙!`);
  } else {
    AUDIO.playWrong();onWrong();
    richToast('💥','Wrong!','Try again!');
  }
}

// ── LEVEL UP ───────────────────────────────────────────────
function getPlayerLevel(xp){return Math.floor((xp||0)/100)+1;}
let _lastPlayerLevel=1;
function checkLevelUp(){
  const newLvl=getPlayerLevel(state.user?.xp||0);
  if(newLvl>_lastPlayerLevel){
    _lastPlayerLevel=newLvl;AUDIO.playLevelUp();
    richToast('🌟','LEVEL UP!',`You reached Player Level ${newLvl}! 🎉`,'levelup-toast');
    const bar=$('#xpBar');
    if(bar){const p=bar.closest('.progress');if(p){p.classList.add('levelup-anim');setTimeout(()=>p.classList.remove('levelup-anim'),700);}}
  }
}

// ── QUESTION PROGRESS ──────────────────────────────────────
function updateQuestionProgress(){
  const level=state.currentLevel;if(!level)return;
  const total=level.challenges.length;
  const done=level.challenges.filter(ch=>state.user?.completed?.includes(`L${level.id}:${ch.id}`)).length;
  const el=$('#questionProgress');if(el)el.textContent=`${done}/${total} done`;
}

// ── SYNC TOP ───────────────────────────────────────────────
function syncTop(){
  const user=state.user;if(!user)return;
  const n=$('#userBadge');        if(n)n.textContent=user.logged_in?user.profile.name:'Guest';
  const x=$('#xpText');           if(x)x.textContent=user.xp;
  const c=$('#coinText');         if(c)c.textContent=user.coins;
  const p=$('#powerText');        if(p)p.textContent=user.power;
  const u=$('#unlockText');       if(u)u.textContent=user.unlocked_level;
  const a=$('#showAuth');         if(a)a.textContent=user.logged_in?'My Account':'Login / Register';
  const bar=$('#xpBar');          if(bar)bar.style.width=`${(user.xp%100)}%`;
  const dailyBtn=$('#btnDailyChallenge');if(dailyBtn)dailyBtn.style.display=user.logged_in?'block':'none';
  updateStreakUI();updateDailyBadge();updateQuestionProgress();checkLevelUp();
}

// ── RENDER LEVELS ──────────────────────────────────────────
function renderLevels(){
  const root=$('#levels');if(!root)return;root.innerHTML='';
  state.levels.forEach(level=>{
    const locked=(!state.user.logged_in&&level.id>1)||level.id>state.user.unlocked_level;
    const done=state.user.completed?.includes(`L${level.id}:MCQ1`)||false;
    const active=state.currentLevel?.id===level.id;
    const el=document.createElement('div');
    el.className=`level-card${locked?' locked':''}${active?' active-level':''}`;
    el.innerHTML=`<h3>Level ${level.id}: ${eh(level.title)}</h3><p>${eh(level.desc)}</p><div class="muted">${locked?'🔒 Locked':(done?'✅ Completed':'⚔ Available')}</div>`;
    el.onclick=()=>{
      if(locked){richToast('🔒','Locked',(level.id>1&&!state.user.logged_in)?'Login required for Level 2+.':'Complete previous level first!');return;}
      loadLevel(level.id);
    };
    root.appendChild(el);
  });
}

// ── BATTLE LOG ────────────────────────────────────────────
function addToBattleLog(message, type = 'info') {
  const logEl = $('#log');
  if (!logEl) return;
  
  const entry = document.createElement('div');
  entry.className = `log-entry log-${type}`;
  entry.innerHTML = `<span class="log-time">${new Date().toLocaleTimeString()}</span> <span class="log-message">${eh(message)}</span>`;
  logEl.appendChild(entry);
  
  // Auto-scroll to bottom
  logEl.scrollTop = logEl.scrollHeight;
}

// ── LOAD LEVEL ─────────────────────────────────────────────
function loadLevel(levelId){
  const level=state.levels.find(x=>x.id===levelId);if(!level)return;
  state.currentLevel=level;stopTimer();
  AUDIO.main.pause();
  if(AUDIO.tracks[levelId]){AUDIO.bg.pause();AUDIO.bg.src=AUDIO.tracks[levelId];AUDIO.bg.currentTime=0;AUDIO.bg.play().catch(()=>{});}
  const t=$('#questTitle');if(t)t.textContent=level.title;
  const d=$('#questDesc'); if(d)d.textContent=level.desc;
  const e=$('#enemyName'); if(e)e.textContent=`${level.enemy.name} • HP ${level.enemy.hp}`;
  
  // Add battle log message for level loading
  addToBattleLog(`Level ${levelId} is loaded: ${level.title}`, 'level');
  
  renderLevels();
  buildChallenges(level);
  updateQuestionProgress();
}

// ── BUILD CHALLENGES ───────────────────────────────────────
function buildChallenges(level){
  const root=$('#challengeArea');if(!root)return;root.innerHTML='';
  const _kl=[];
  level.challenges.forEach((ch,idx)=>{
    const key=`L${level.id}:${ch.id}`;
    const completed=state.user?.completed?.includes(key);
    const card=document.createElement('div');
    card.className='challenge'+((!completed&&idx===0)?' active-challenge':'');
    let html=`<div class="row"><h4>${eh(ch.title)}</h4><div class="status ${completed?'good':'warn'}"><span class="sdot"></span>${completed?'Done':'Pending'}</div></div><p>${eh(ch.prompt)}</p>`;
    if(ch.type==='mcq'){
      html+=`<div class="mcq">`+ch.options.map((o,i)=>`<div class="opt" data-answer="${i}"><div class="key">${String.fromCharCode(65+i)}</div><div>${eh(o)}</div></div>`).join('')+`</div>`;
      if(!completed)html+=`<div class="kbd-bar">⌨ Press `+ch.options.map((_,i)=>`<kbd>${String.fromCharCode(65+i)}</kbd>`).join(' ')+` to select</div>`;
    } else if(ch.type==='predict'){
      html+=`<div class="input-row"><input class="in answer-input" placeholder="Type your answer…"/><button class="btn primary submit-answer">Submit</button></div>`;
      if(!completed)html+=`<div class="kbd-bar">⌨ Press <kbd>Enter</kbd> to submit</div>`;
    } else if(ch.type==='run'){
      html+=`<div class="codebox"><textarea spellcheck="false">${eh(ch.starter)}</textarea><div class="out">Output will appear here…</div></div><div class="input-row"><button class="btn primary submit-answer">▶ Run & Check</button></div>`;
    }
    if(!completed&&ch.hint){
      html+=`<div style="margin-top:8px;"><button class="btn ghost hint-btn" style="font-size:11px;padding:6px 10px;">💡 Hint (${HINT_COST} 🪙)</button><div class="hint-row" style="display:none;">💡 <span class="hint-text"></span></div></div>`;
    }
    card.innerHTML=html;root.appendChild(card);
    if(completed)return;
    // MCQ
    if(ch.type==='mcq'){
      const opts=card.querySelectorAll('.opt');
      opts.forEach(btn=>{
        btn.onclick=()=>{
          opts.forEach(o=>o.classList.remove('selected'));btn.classList.add('selected');
          stopTimer();submitChallenge(level.id,ch.id,Number(btn.dataset.answer));
        };
      });
      const kfn=e=>{const i='ABCD'.indexOf(e.key.toUpperCase());if(i>=0&&i<opts.length)opts[i].click();};
      document.addEventListener('keydown',kfn);_kl.push({el:document,fn:kfn});
      startTimer(()=>{opts.forEach(o=>o.classList.add('wrong'));setTimeout(()=>opts.forEach(o=>o.classList.remove('wrong')),800);AUDIO.playWrong();onWrong();richToast('⏱',"Time's up!",'Villain attacks!');});
    }
    // Predict
    if(ch.type==='predict'){
      const inp=card.querySelector('.answer-input');
      const btn=card.querySelector('.submit-answer');
      btn.onclick=()=>{stopTimer();submitChallenge(level.id,ch.id,inp.value||'');};
      inp.addEventListener('keydown',e=>{if(e.key==='Enter'){btn.click();}});
      inp.addEventListener('focus',()=>startTimer(()=>{AUDIO.playWrong();onWrong();richToast('⏱',"Time's up!",'Too slow!');}));
    }
    // Run
    if(ch.type==='run'){
      const btn=card.querySelector('.submit-answer');
      btn.onclick=()=>{stopTimer();submitChallenge(level.id,ch.id,card.querySelector('textarea')?.value||'');};
    }
    // Hint
    const hb=card.querySelector('.hint-btn');if(hb)hb.onclick=()=>buyHint(card,ch);
  });
  // Store keyboard listeners to clean up on next build
  window._activeKL=_kl;
}

// ── SUBMIT ─────────────────────────────────────────────────
async function submitChallenge(levelId,challengeId,answer){
  stopTimer();
  // Clean up keyboard listeners
  (window._activeKL||[]).forEach(({el,fn})=>el.removeEventListener('keydown',fn));
  window._activeKL=[];
  try{
    const data=await api('/api/submit',{method:'POST',body:JSON.stringify({level_id:levelId,challenge_id:challengeId,answer})});
    state.user=data.user||{...state.user,...data.guest};
    if(data.guest){state.user.xp=data.guest.xp;state.user.coins=data.guest.coins;state.user.power=data.guest.power;state.user.completed=data.guest.completed;}
    if(data.correct){
      onCorrect();AUDIO.playCorrect();
      const bonus=Math.round((state.comboMultiplier-1)*10);
      if(bonus>0){state.user.xp+=bonus;richToast('✅','Correct!',`+${bonus} combo bonus! (${state.comboMultiplier}×)`);}
      else richToast('✅','Correct!','Enemy bonked! 🎯');
    } else {
      onWrong();AUDIO.playWrong();richToast('💥','Wrong!','The villain strikes back!');
    }
    syncTop();renderLevels();
    const level=state.levels.find(l=>l.id===levelId);
    if(level)buildChallenges(level);
    updateQuestionProgress();
    const allDone=level?.challenges.every(ch=>state.user.completed?.includes(`L${levelId}:${ch.id}`));
    if(allDone){AUDIO.playWin();setTimeout(()=>richToast('🏆','Level Complete!',`${level.title} conquered!`),600);}
  }catch(err){richToast('⚠️','Error',err.message||'Something went wrong.');}
}

// ── MODAL HELPERS ──────────────────────────────────────────
function openModal(id){const el=document.getElementById(id);if(el)el.classList.add('show');}
function closeModal(id){const el=document.getElementById(id);if(el)el.classList.remove('show');}

// ── BOOTSTRAP ──────────────────────────────────────────────
async function refresh(){
  const data=await api('/api/bootstrap');
  state.user=data.user;
  if(sessionStorage.guestState&&!state.user.logged_in){
    try{const g=JSON.parse(sessionStorage.guestState);state.user={...state.user,...g,completed:g.completed||[]};}catch{}
  }
  state.levels=data.levels;
  _lastPlayerLevel=getPlayerLevel(state.user.xp);
  try{state.streak=Number(localStorage.getItem(STREAK_KEY))||0;}catch{state.streak=0;}
  state.dailyDone=isDailyDone();
  syncTop();renderLevels();updateDailyBadge();playMainMusic();
}

// ── BUTTON WIRING ──────────────────────────────────────────
document.addEventListener('DOMContentLoaded',()=>{
  const on=(sel,event,fn)=>{const el=$(sel);if(el)el.addEventListener(event,fn);};

  on('#showAuth','click',()=>{
    if(state.user?.logged_in){
      const n=$('#profileName'),p=$('#profilePhone');
      if(n)n.value=state.user.profile.name;if(p)p.value=state.user.profile.phone;
      $('#profileDialog')?.showModal();
    } else $('#authDialog')?.showModal();
  });

  on('#registerBtn','click',async()=>{
    try{
      const data=await api('/api/register',{method:'POST',body:JSON.stringify({name:$('#registerName')?.value,phone:$('#registerPhone')?.value,email:$('#registerEmail')?.value,password:$('#registerPassword')?.value})});
      state.user=data.user;$('#authDialog')?.close();syncTop();renderLevels();playMainMusic();
      richToast('🎉','Welcome!','Account created. Quest begins!');
      // Show daily challenge if not yet done today and setting is enabled
      if(!isDailyDone()&&(typeof settings==='undefined'||settings.dailyPopupEnabled!==false)){setTimeout(()=>openDailyChallenge(),800);}
    }catch(err){richToast('❌','Error',err.message);}
  });

  on('#loginBtn','click',async()=>{
    try{
      const data=await api('/api/login',{method:'POST',body:JSON.stringify({email:$('#loginEmail')?.value,password:$('#loginPassword')?.value})});
      state.user=data.user;$('#authDialog')?.close();syncTop();renderLevels();playMainMusic();
      richToast('⚔️','Welcome back!','The dungeon awaits.');
      // Show daily challenge if not yet done today and setting is enabled
      if(!isDailyDone()&&(typeof settings==='undefined'||settings.dailyPopupEnabled!==false)){setTimeout(()=>openDailyChallenge(),800);}
    }catch(err){richToast('❌','Login failed',err.message);}
  });

  on('#logoutBtn','click',async()=>{
    await api('/api/logout',{method:'POST'});$('#profileDialog')?.close();await refresh();
    richToast('👋','Logged out','Back to guest mode.');
  });

  on('#saveProfileBtn','click',async()=>{
    try{
      const data=await api('/api/profile',{method:'POST',body:JSON.stringify({name:$('#profileName')?.value,phone:$('#profilePhone')?.value})});
      state.user=data.user;$('#profileDialog')?.close();syncTop();richToast('✅','Saved','Profile updated!');
    }catch(err){richToast('❌','Error',err.message);}
  });

  on('#showLeaderboard','click',async()=>{
    const data=await api('/api/leaderboard');
    const body=$('#leaderboardBody');
    if(body)body.innerHTML=data.items.map((item,idx)=>`<div class="leader-row"><strong>#${idx+1} ${eh(item.name)}</strong><br>XP ${item.xp} • Coins ${item.coins} • Unlocked ${item.unlocked_level}</div>`).join('')||'<p>No scores yet.</p>';
    $('#leaderboardDialog')?.showModal();
  });

  on('#btnDailyChallenge','click',()=>{
    if(state.user?.logged_in===false){richToast('🔐','Login required','Daily challenge is for registered users only.');return;}
    if(isDailyDone()){richToast('✅','Already done','Come back tomorrow!');return;}
    openDailyChallenge();
  });

  const tt=$('#toggleTimer');
  if(tt){tt.checked=state.timerEnabled;tt.onchange=()=>{state.timerEnabled=tt.checked;if(!state.timerEnabled)stopTimer();};}

  document.addEventListener('keydown',e=>{if(e.key==='Escape')stopTimer();});

  refresh();
});

// ── SETTINGS HELPERS ───────────────────────────────────────
function applyAudioSettings({bgmVolume,sfxVolume,muted,musicEnabled,sfxEnabled}){
  if(typeof bgmVolume==='number')AUDIO._bgmVolume=bgmVolume/100;
  if(typeof sfxVolume==='number')AUDIO._sfxVolume=sfxVolume/100;
  if(typeof muted==='boolean')AUDIO._muted=muted;
  if(typeof musicEnabled==='boolean')AUDIO._musicEnabled=musicEnabled;
  if(typeof sfxEnabled==='boolean')AUDIO._sfxEnabled=sfxEnabled;
  AUDIO.applyBgmVolume();
}