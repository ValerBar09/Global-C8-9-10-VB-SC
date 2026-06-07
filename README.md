# Continuous Probability Modeling — G10 LE4

Interactive webpage for continuous probability distributions modeling.

## Files
```
index.html          Main page (C8 + C9 + C10 + AI Record)
css/style.css       Styling
js/math.js          Probability math (PDFs, CDFs, estimation)
js/chart.js         Interactive Canvas chart engine
js/c8.js            Simulation mode controller
js/c9.js            Data modeling mode controller
data/dataset1.csv   Sample dataset (normal-like)
data/dataset2.csv   Sample dataset (uniform-like)
data/dataset3.csv   Sample dataset (triangular-like)
```

## Features (C8)
- **5 distributions**: Normal, Uniform, Triangular, Linear, Piecewise
- **Interactive charts**: Drag to pan, scroll to zoom, touch-pinch
- **Live probability**: P(X < b), P(X > a), P(a < X < b) with shading
- **Real-time updates**: All graphs update as parameters change

## Features (C9)
- CSV file upload (drag & drop or click)
- Manual data entry
- Parameter estimation for all 5 distribution types
- Histogram + fitted PDF overlay
- Descriptive statistics
- P(μ−σ < X < μ+σ) and tail probability calculations
- Model interpretation text

## Deploy to GitHub Pages

1. Create a GitHub account at https://github.com
2. Create a new repository named `prob-modeling` (public)
3. Upload all these files maintaining the folder structure
4. Go to Settings → Pages → Source: Deploy from branch → main → / (root)
5. Your site will be live at: `https://your-username.github.io/prob-modeling`

## Update AI Links
After deploying, update the AI conversation links in index.html:
```html
<a class="ai-link" href="YOUR_CLAUDE_CONVERSATION_URL" ...>
```

## Requirements Met
- [x] C8: All 5 distribution types with interactive PDFs
- [x] C8: Probability below, above, between with visual shading
- [x] C8: Parameters update graph in real time
- [x] C9: CSV upload and manual data entry
- [x] C9: Parameter estimation for all distributions
- [x] C9: Histogram + fitted PDF on same graph
- [x] C9: Model interpretation
- [x] C9: P(μ±σ) and tail calculations
- [x] AI Development Record section in webpage
- [x] Deployed webpage link placeholder

## Teacher
Nicolás López Cuéllar · Global Economics · Grade 10 · Term 3 · 2025–2026
