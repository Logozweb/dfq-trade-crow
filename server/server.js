require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const app = require('./app');

const PORT = process.env.PORT || 5000;

// Determine if Vite dist directory exists
const distDir = path.join(__dirname, '..', 'dist');
const rootDir = path.join(__dirname, '..');

if (fs.existsSync(distDir)) {
  console.log('[Server] Serving production Vite build from dist/');
  app.use('/assets', express.static(path.join(distDir, 'assets')));
  app.use('/assets', express.static(path.join(rootDir, 'assets')));
  app.use(express.static(distDir));
} else {
  console.log('[Server] Serving static files from workspace root');
  app.use(express.static(rootDir));
}

// Explicit Root Route
app.get('/', (req, res) => {
  if (fs.existsSync(path.join(distDir, 'index.html'))) {
    return res.sendFile(path.join(distDir, 'index.html'));
  }
  res.sendFile(path.join(rootDir, 'index.html'));
});

// Rewrites for legacy PHP URLs to modern HTML endpoints
app.get('/trader.php', (req, res) => {
  res.redirect(`/trader.html?id=${req.query.id || ''}`);
});

app.get('/ticket.php', (req, res) => {
  res.redirect(`/ticket.html?id=${req.query.id || ''}`);
});

app.get('/admin.php', (req, res) => {
  res.redirect('/admin.html');
});

// Fallback for direct HTML navigation
app.use((req, res, next) => {
  if (req.method !== 'GET') return next();
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/assets')) {
    return next();
  }
  const requestedFile = path.join(fs.existsSync(distDir) ? distDir : rootDir, req.path);
  if (fs.existsSync(requestedFile) && fs.statSync(requestedFile).isFile()) {
    return res.sendFile(requestedFile);
  }
  res.sendFile(path.join(fs.existsSync(distDir) ? distDir : rootDir, 'index.html'));
});

if (typeof PhusionPassenger !== 'undefined') {
  PhusionPassenger.configure({ autoInstall: false });
}

const listenTarget = (typeof PhusionPassenger !== 'undefined') ? 'passenger' : (process.env.PORT || 5000);

const server = app.listen(listenTarget, () => {
  console.log(`====================================================`);
  console.log(`🚀 DFQ Trade Escrow Server is running!`);
  console.log(`   Target: ${listenTarget}`);
  console.log(`   API: /api/items`);
  console.log(`====================================================`);
});

module.exports = server;
