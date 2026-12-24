import '../ko.ts';
import { test } from 'node:test';
import { order } from './order.ts';

const normal: Record<string, string>[] = [{}, { delay: '2000' }, { anim: '600' }, { delay: '1500', anim: '500' }, { change: 'layout' }];
for (const params of normal) {
  test(`The working app passes ${JSON.stringify(params)}`, () => order(params, 10_000));
}
