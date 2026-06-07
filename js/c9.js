// ──────────────────────────────────────────
//  C9 — DATA MODELING MODE
// ──────────────────────────────────────────

const C9 = (() => {
  let chart = null;
  let currentData = [];
  let currentFit = 'normal';

  const fitColors = {
    normal:         { line:'#4f8ef7', shade:'rgba(79,142,247,0.25)' },
    uniform:        { line:'#34d399', shade:'rgba(52,211,153,0.25)' },
    triangular:     { line:'#fb923c', shade:'rgba(251,146,60,0.25)'  },
    linear:         { line:'#a78bfa', shade:'rgba(167,139,250,0.25)' },
    piecewise:      { line:'#f87171', shade:'rgba(248,113,113,0.25)' },
  };

  function init() {
    chart = new ProbChart('c9-canvas');

    // Upload zone
    const zone = document.getElementById('c9-upload-zone');
    const fileInput = document.getElementById('c9-file-input');

    zone?.addEventListener('click', ()=>fileInput?.click());
    zone?.addEventListener('dragover', e=>{ e.preventDefault(); zone.classList.add('dragover'); });
    zone?.addEventListener('dragleave', ()=>zone.classList.remove('dragover'));
    zone?.addEventListener('drop', e=>{
      e.preventDefault(); zone.classList.remove('dragover');
      const f=e.dataTransfer.files[0];
      if(f) processFile(f);
    });
    fileInput?.addEventListener('change', e=>{ if(e.target.files[0]) processFile(e.target.files[0]); });

    // Manual data input
    document.getElementById('c9-manual-btn')?.addEventListener('click', ()=>{
      const txt=document.getElementById('c9-manual-input')?.value||'';
      const data=txt.split(/[\n,;\s]+/).map(Number).filter(v=>!isNaN(v)&&isFinite(v));
      if(data.length>1) { currentData=data; updateFit(); renderStats(); showStatus(`Loaded ${data.length} values.`); }
      else showStatus('Enter at least 2 numbers separated by commas or newlines.','error');
    });

    // Fit selector
    document.querySelectorAll('.fit-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        document.querySelectorAll('.fit-btn').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        currentFit=btn.dataset.fit;
        updateFit();
      });
    });

    // Bins slider
    document.getElementById('c9-bins')?.addEventListener('input', e=>{
      document.getElementById('c9-bins-val').textContent=e.target.value;
      updateFit();
    });

    // Reset zoom
    document.getElementById('c9-reset-zoom')?.addEventListener('click', ()=>chart.autoView());

    // Demo datasets
    document.querySelectorAll('.demo-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const type=btn.dataset.demo;
        currentData=generateDemo(type);
        showStatus(`Loaded demo: ${type} (${currentData.length} pts)`);
        updateFit(); renderStats();
      });
    });
  }

  function processFile(file) {
    const reader=new FileReader();
    reader.onload=e=>{
      const text=e.target.result;
      const data=parseCSV(text);
      if(data.length<2){ showStatus('Could not parse numeric data from CSV.','error'); return; }
      currentData=data;
      showStatus(`✓ Loaded "${file.name}" — ${data.length} values.`);
      updateFit();
      renderStats();
    };
    reader.readAsText(file);
  }

  function parseCSV(text) {
    const lines=text.trim().split('\n');
    const values=[];
    for(const line of lines){
      const parts=line.split(/[,;\t]/);
      for(const p of parts){
        const v=parseFloat(p.trim());
        if(!isNaN(v)&&isFinite(v)) values.push(v);
      }
    }
    return values;
  }

  function updateFit() {
    if(!currentData.length){ showStatus('No data loaded.','warning'); return; }
    if(!chart) return;

    const numBins=parseInt(document.getElementById('c9-bins')?.value||20);
    const hist=ProbMath.buildHistogram(currentData, numBins);

    // Estimate params
    let params={}, pdfFn, paramDisplay=[], interpretation='';

    switch(currentFit) {
      case 'normal': {
        params=ProbMath.fitNormal(currentData);
        pdfFn=x=>ProbMath.normalPDF(x,params.mu,params.sigma);
        paramDisplay=[{k:'μ (mean)',v:params.mu.toFixed(4)},{k:'σ (std dev)',v:params.sigma.toFixed(4)}];
        interpretation=interpretFit('normal',params,currentData,hist);
        break;
      }
      case 'uniform': {
        params=ProbMath.fitUniform(currentData);
        pdfFn=x=>ProbMath.uniformPDF(x,params.a,params.b);
        paramDisplay=[{k:'a (min)',v:params.a.toFixed(4)},{k:'b (max)',v:params.b.toFixed(4)},{k:'height',v:(1/(params.b-params.a)).toFixed(4)}];
        interpretation=interpretFit('uniform',params,currentData,hist);
        break;
      }
      case 'triangular': {
        params=ProbMath.fitTriangular(currentData);
        pdfFn=x=>ProbMath.triangularPDF(x,params.a,params.b,params.c);
        paramDisplay=[{k:'a (min)',v:params.a.toFixed(4)},{k:'b (max)',v:params.b.toFixed(4)},{k:'c (mode)',v:params.c.toFixed(4)}];
        interpretation=interpretFit('triangular',params,currentData,hist);
        break;
      }
      case 'linear': {
        params=ProbMath.fitLinear(currentData);
        pdfFn=x=>ProbMath.linearPDF(x,params.a,params.b,params.increasing);
        paramDisplay=[{k:'a (min)',v:params.a.toFixed(4)},{k:'b (max)',v:params.b.toFixed(4)},{k:'direction',v:params.increasing?'Increasing':'Decreasing'}];
        interpretation=interpretFit('linear',params,currentData,hist);
        break;
      }
      case 'piecewise': {
        const pieces=ProbMath.fitPiecewiseUniform(currentData,4);
        params={pieces};
        pdfFn=x=>ProbMath.piecewisePDF(x,pieces);
        paramDisplay=pieces.map((p,i)=>({k:`Bin ${i+1} [${p.a.toFixed(2)},${p.b.toFixed(2)}]`,v:`h=${parseFloat(p.formula).toFixed(4)}`}));
        interpretation=interpretFit('piecewise',params,currentData,hist);
        break;
      }
    }

    const col=fitColors[currentFit];

    // Build PDF curve
    const xMin=hist.min-(hist.max-hist.min)*0.1;
    const xMax=hist.max+(hist.max-hist.min)*0.1;
    const pts=ProbChart.samplePDF(pdfFn, xMin, xMax, 600);

    chart.setHistogram(hist.bins, 'rgba(126,184,247,0.25)', 'rgba(126,184,247,0.5)');
    chart.setSeries([{
      points: pts,
      color: col.line,
      fill: false,
      label: currentFit.charAt(0).toUpperCase()+currentFit.slice(1)+' fit',
      lineWidth: 2.5,
      dash: []
    }]);
    chart.autoView();

    // Probability calculations
    const mu = params.mu||ProbMath.mean(currentData);
    const sigma = params.sigma||ProbMath.std(currentData);
    const p1 = ProbMath.numericalIntegral(pdfFn, mu-sigma, mu+sigma, 500);
    const p2 = ProbMath.numericalIntegral(pdfFn, -Infinity===xMin?xMin:hist.min-10*(hist.max-hist.min), mu-2*sigma, 500)
              + ProbMath.numericalIntegral(pdfFn, mu+2*sigma, xMax+10*(hist.max-hist.min), 500);

    // Display params
    renderParams(paramDisplay);
    renderInterpretation(interpretation);
    renderProbCalcs(mu, sigma, p1, Math.min(1,Math.max(0,p2)));
    clearError();
  }

  function renderStats() {
    if(!currentData.length) return;
    const mu=ProbMath.mean(currentData);
    const sigma=ProbMath.std(currentData);
    const mn=ProbMath.min(currentData);
    const mx=ProbMath.max(currentData);

    const el=document.getElementById('c9-stats');
    if(!el) return;
    el.innerHTML=`
      <div class="stat-chip"><span class="val">${currentData.length}</span><span class="lbl">n</span></div>
      <div class="stat-chip"><span class="val">${mu.toFixed(3)}</span><span class="lbl">Mean</span></div>
      <div class="stat-chip"><span class="val">${sigma.toFixed(3)}</span><span class="lbl">Std Dev</span></div>
      <div class="stat-chip"><span class="val">${mn.toFixed(3)}</span><span class="lbl">Min</span></div>
      <div class="stat-chip"><span class="val">${mx.toFixed(3)}</span><span class="lbl">Max</span></div>
    `;
  }

  function renderParams(paramDisplay) {
    const el=document.getElementById('c9-params');
    if(!el) return;
    el.innerHTML=paramDisplay.map(p=>
      `<div class="param-chip"><span class="key">${p.k}</span><span class="val">${p.v}</span></div>`
    ).join('');
  }

  function renderInterpretation(text) {
    const el=document.getElementById('c9-interpretation');
    if(!el) return;
    el.innerHTML=`<p>${text}</p>`;
    el.parentElement.style.display='block';
  }

  function renderProbCalcs(mu, sigma, p1, p2) {
    const el=document.getElementById('c9-prob-calcs');
    if(!el) return;
    el.innerHTML=`
      <div class="result-box" style="margin:0">
        <div><div class="result-label">P(μ − σ &lt; X &lt; μ + σ)</div>
        <div style="font-size:0.75rem;color:var(--text3);margin-top:2px">= P(${(mu-sigma).toFixed(3)} &lt; X &lt; ${(mu+sigma).toFixed(3)})</div></div>
        <div class="result-value">${(p1*100).toFixed(3)}%</div>
      </div>
      <div class="result-box" style="margin:0">
        <div><div class="result-label">P(X &lt; μ−2σ or X &gt; μ+2σ)</div>
        <div style="font-size:0.75rem;color:var(--text3);margin-top:2px">Tails beyond ±2σ</div></div>
        <div class="result-value">${(p2*100).toFixed(3)}%</div>
      </div>
    `;
  }

  function interpretFit(dist, params, data, hist) {
    const mu=ProbMath.mean(data);
    const sigma=ProbMath.std(data);
    const sk=skewness(data);
    const rng=ProbMath.max(data)-ProbMath.min(data);

    const msgs={
      normal: Math.abs(sk)<0.5
        ? `<strong>Good fit candidate.</strong> The data has low skewness (${sk.toFixed(2)}), suggesting approximate normality. The normal distribution with μ=${params.mu?.toFixed(3)} and σ=${params.sigma?.toFixed(3)} models the bell shape reasonably.`
        : `<strong>Moderate fit.</strong> Skewness = ${sk.toFixed(2)} indicates the data is not perfectly symmetric. The normal model may underfit the tails. Consider verifying with a histogram overlay.`,
      uniform: Math.abs(sk)<0.3
        ? `<strong>Plausible fit.</strong> The uniform distribution assumes constant density from ${params.a?.toFixed(3)} to ${params.b?.toFixed(3)}. If the histogram bars are roughly equal height, this is a reasonable model.`
        : `<strong>Likely poor fit.</strong> The data shows skewness (${sk.toFixed(2)}), which conflicts with a uniform distribution's flat shape. The histogram will show where the fit fails.`,
      triangular: `<strong>Triangular model.</strong> Estimated mode at c=${params.c?.toFixed(3)}, range [${params.a?.toFixed(2)}, ${params.b?.toFixed(2)}]. This model is appropriate when data has a clear peak and drops off linearly. Inspect histogram overlap.`,
      linear: `<strong>Linear model (${params.increasing?'increasing':'decreasing'}).</strong> Based on mean position relative to midpoint. This model is appropriate if density monotonically increases or decreases across [${params.a?.toFixed(2)}, ${params.b?.toFixed(2)}].`,
      piecewise: `<strong>Piecewise uniform model.</strong> Divides data into 4 bins and fits a histogram-based step function. This is the most flexible model and always matches the histogram shape. It may overfit for small samples.`,
    };
    return msgs[dist]||'Interpretation not available.';
  }

  function skewness(data) {
    const m=ProbMath.mean(data), s=ProbMath.std(data), n=data.length;
    if(s===0) return 0;
    return data.reduce((a,x)=>a+((x-m)/s)**3,0)/n;
  }

  function showStatus(msg,type='ok') {
    const el=document.getElementById('c9-status');
    if(!el) return;
    el.textContent=msg;
    el.style.color=type==='error'?'var(--red)':type==='warning'?'var(--yellow)':'var(--green)';
  }

  function clearError() {
    const el=document.getElementById('c9-error');
    if(el) el.style.display='none';
  }

  function generateDemo(type) {
    const n=300;
    const data=[];
    if(type==='normal'){
      for(let i=0;i<n;i++) data.push(boxMuller(50,10));
    } else if(type==='uniform'){
      for(let i=0;i<n;i++) data.push(20+Math.random()*60);
    } else if(type==='triangular'){
      for(let i=0;i<n;i++) data.push(triangRand(0,10,3));
    }
    return data;
  }

  function boxMuller(mu,sigma) {
    const u=Math.random(), v=Math.random();
    return mu + sigma*Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);
  }

  function triangRand(a,b,c) {
    const u=Math.random(), fc=(c-a)/(b-a);
    if(u<fc) return a+Math.sqrt(u*(b-a)*(c-a));
    return b-Math.sqrt((1-u)*(b-a)*(b-c));
  }

  return { init, updateFit };
})();
