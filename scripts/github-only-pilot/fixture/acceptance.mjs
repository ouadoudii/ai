import { mealLocationLabel } from './meal-location.mjs';

const rows = [
  ['', 'غير محدد', 'unknown'],
  ['   ', 'غير محدد', 'unknown'],
  [undefined, 'غير محدد', 'unknown'],
  ['  Café Atlas   ', 'Café Atlas', 'explicit'],
  ['في المنزل', 'في المنزل', 'explicit'],
  ['خارج المنزل', 'خارج المنزل', 'explicit'],
];
const wrong = rows.filter(([input, expected]) => mealLocationLabel(input) !== expected);
if (!wrong.length) {
  console.log('six_acceptance_cases_pass');
} else if (wrong.length === 3 && wrong.every(([input, , kind]) => kind === 'unknown' && mealLocationLabel(input) === 'في المنزل')) {
  console.log('expected_home_default_regression');
  process.exitCode = 42;
} else {
  console.log('unexpected_acceptance_failure');
  process.exitCode = 1;
}
