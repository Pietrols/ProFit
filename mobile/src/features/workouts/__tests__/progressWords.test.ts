import { expect, it } from 'vitest';
import { finishQuestion, progressLine, routineLine } from '../progressWords';

const planned = {
  completed: 7,
  total: 9,
  originalCompleted: 7,
  originalTotal: 9,
  originalOmitted: 0,
  addedCompleted: 0,
};

it('says one short line when the workout follows the plan', () => {
  expect(progressLine(planned)).toBe('7 of 9 sets done');
  expect(progressLine({ completed: 0, total: 1 })).toBe('0 of 1 set done');
  expect(routineLine(planned)).toBeNull();
});

it('mentions skipped and extra sets only when there are some', () => {
  const changed = { ...planned, completed: 3, originalCompleted: 2, originalTotal: 8 };
  expect(routineLine({ ...changed, originalOmitted: 1, addedCompleted: 1 })).toBe(
    'Your routine: 2 of 8 sets done, 1 skipped, 1 extra',
  );
  expect(routineLine({ ...changed, originalOmitted: 1 })).toBe(
    'Your routine: 2 of 8 sets done, 1 skipped',
  );
});

it('says what finishing early means', () => {
  expect(finishQuestion(planned)).toBe(
    'Finish now? 7 of 9 sets done, 2 left. Sets you did not log count as missed.',
  );
  expect(finishQuestion({ ...planned, completed: 9 })).toBe('Finish? 9 of 9 sets done.');
});
