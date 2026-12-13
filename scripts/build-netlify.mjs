import {cp, mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {landing,shell} from '../public/market/shell.mjs';
import {appIconLinks} from '../public/market/icons.mjs';
import {brand} from '../public/market/domain.mjs';
const {version} = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const out=new URL('../netlify-dist/',import.meta.url);
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});await cp(new URL('../public/',import.meta.url),out,{recursive:true});
const iconLinks = appIconLinks.map(link => {
  const attributes = Object.entries(link).map(([name, value]) => `${name}="${value}"`).join(' ');
  return `<link ${attributes}>`;
}).join('');
const html='<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="letmallow-version" content="'+version+'"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><meta name="description" content="Explore a fictional rental marketplace for England and Wales, including islands."><title>'+brand+' · Rental marketplace demo</title>'+iconLinks+'<link rel="stylesheet" href="/market/style.css"><link rel="preload" as="font" href="/market/fonts/dm-sans.woff2" type="font/woff2" crossorigin><script src="/market/history.js"></script><script type="module" src="/market/app.mjs"></script></head><body>'+shell({showLanding:false})+'<template id="landing-content">'+landing()+'</template><script src="/market/landing-boot.js"></script></body></html>';
await writeFile(new URL('index.html',out),html);
await writeFile(new URL('_headers',out),'/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Robots-Tag: noindex, nofollow\n  Content-Security-Policy: default-src \'self\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data:; connect-src \'self\'; object-src \'none\'; base-uri \'none\'; form-action \'none\'\n');
console.log('Built the standalone LetMallow demo.');
