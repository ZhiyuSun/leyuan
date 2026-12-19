import {chromium} from 'playwright';
import {mkdir,stat} from 'node:fs/promises';
import assert from 'node:assert/strict';

// Redraw the park's double arch and drop arrow for the Toy app tile.
const browser=await chromium.launch();
try{
  const side=896;
  const page=await browser.newPage({viewport:{width:side,height:side},offline:true});
  await page.setContent(`<!doctype html><style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>
  <svg viewBox="0 0 1000 1000" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="night" x1=".2" y1="0" x2=".8" y2="1">
        <stop stop-color="#203c5b"/><stop offset=".46" stop-color="#0b223a"/><stop offset="1" stop-color="#060e1d"/>
      </linearGradient>
      <radialGradient id="sun" r=".68" cy=".92">
        <stop stop-color="#f47d27" stop-opacity=".48"/><stop offset=".52" stop-color="#da5b24" stop-opacity=".15"/><stop offset="1" stop-color="#f37835" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="ivory" x1="0" y1="0" x2=".15" y2="1">
        <stop stop-color="#fff"/><stop offset=".55" stop-color="#fff6e6"/><stop offset="1" stop-color="#ffdeb2"/>
      </linearGradient>
      <linearGradient id="amber" x2=".13" y2="1">
        <stop stop-color="#ffe19e"/><stop offset=".48" stop-color="#ffc258"/><stop offset="1" stop-color="#ff9439"/>
      </linearGradient>
      <path id="arches" d="M191 660V448a309 309 0 0 1 618 0v212M333 492V448a167 167 0 0 1 334 0v44"/>
      <path id="base" d="M130 834H870"/>
      <path id="arrow" d="M500 446V710M388 605l112 111 112-111"/>
      <path id="glint" d="M0 -49C4 -15 16 -4 47 0C14 4 4 15 0 49C-4 15-16 4-47 0C-14-4-4-15 0-49Z"/>
    </defs>
    <rect width="1000" height="1000" fill="url(#night)"/>
    <rect width="1000" height="1000" fill="url(#sun)"/>
    <g fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="83">
      <g stroke="#030917" opacity=".48" transform="translate(0,25)">
        <use href="#arches"/><use href="#base"/><use href="#arrow"/>
      </g>
      <g stroke="#a96235" transform="translate(0,11)">
        <use href="#arches"/><use href="#base"/>
      </g>
      <g stroke="url(#ivory)">
        <use href="#arches"/>
      </g>
      <use href="#base" stroke="#ffebce"/>
      <use href="#arrow" stroke="#9b3e14" transform="translate(0,11)"/>
      <use href="#arrow" stroke="url(#amber)"/>
    </g>
    <g fill="#ffcd72"><use href="#glint" transform="translate(803 166) scale(1.09)"/><use href="#glint" transform="translate(884 226) scale(.55)"/></g>
    <use href="#glint" fill="#fff6df" transform="translate(151 217) scale(.68)"/>
  </svg>`);
  await mkdir('dist/toy-assets',{recursive:true});
  const path='dist/toy-assets/icon.jpg';
  await page.screenshot({path,quality:95});
  const {size}=await stat(path);
  assert(side<=1024&&size<=512000);
  console.log(path,side,size);
  await page.setViewportSize({width:56,height:56});
  await page.screenshot({path:'.check/toy-icon-small.png'});
}finally{await browser.close()}
