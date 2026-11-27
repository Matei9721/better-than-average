import test from 'node:test';
import assert from 'node:assert/strict';
import {passportPageCount,passportPageStart} from '../passport.js';

test('a passport starts with its summary and reserves paper beyond the collection',()=>{
  for(const stamps of [0,1,4,5,8,9,35]) {
    const total=passportPageCount(stamps);
    assert.equal(total%2,0,'desktop spreads must have two pages');
    assert.ok(total>1+Math.ceil(stamps/4),'keep room after earned stamps');
    assert.equal(passportPageStart(0,true,total),0);
    assert.equal(passportPageStart(0,false,total),0);
  }
});

test('resizing preserves the current page in a valid spread and clamps removed pages',()=>{
  assert.equal(passportPageStart(3,false,6),2);
  assert.equal(passportPageStart(3,true,6),3);
  assert.equal(passportPageStart(5,false,4),2);
  assert.equal(passportPageStart(5,true,4),3);
  assert.equal(passportPageStart(-1,true,4),0);
});
