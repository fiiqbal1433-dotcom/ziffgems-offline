#!/usr/bin/env node
'use strict';
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const file=path.join(__dirname,'..','server','.owner-auth.json');
const reset=process.argv.includes('--reset');
if(fs.existsSync(file)&&!reset){console.log('Owner password already configured. To rotate it locally, run: node scripts/setup-owner.js --reset');process.exit(0)}
const chars='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
const password=Array.from(crypto.randomBytes(24),n=>chars[n%chars.length]).join('');
const salt=crypto.randomBytes(24).toString('hex');
const hash=crypto.scryptSync(password,salt,64).toString('hex');
fs.writeFileSync(file,JSON.stringify({version:1,salt,hash,createdAt:new Date().toISOString()},null,2),{mode:0o600});
console.log('\n=============================================');
console.log('  ZIFF GEMS - NEW PRIVATE OWNER PASSWORD');
console.log('=============================================');
console.log(password);
console.log('=============================================');
console.log('Copy this now into a safe password manager.');
console.log('This password is NOT saved in plain text.');
console.log('Do NOT share it in the public website.');
console.log('To change it later: node scripts/setup-owner.js --reset');
console.log('=============================================\n');
