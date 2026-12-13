import { calculateOdds, yearFraction } from './probability.js';

const form = document.querySelector('#calculator-form');
const result = document.querySelector('.result');
const status = document.querySelector('#form-status');
const now = new Date();
const dateInput = document.querySelector('#met-date');
dateInput.max = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
for (const input of form.querySelectorAll('[name$="BirthYear"]')) input.max = now.getFullYear();

const cityLabels = new Map();
const searches = new Map();
let rowCounter = 0;
let revision = 0;

function cityLabel(city) {
  return [...new Set([city.name, city.admin1, city.country].filter(Boolean))].join(', ');
}

const offlineCities=[{"id": 1, "name": "Seoul", "country": "South Korea", "population": 9400000}, {"id": 2, "name": "London", "country": "United Kingdom", "population": 8900000}, {"id": 3, "name": "Berlin", "country": "Germany", "population": 3700000}, {"id": 4, "name": "New York", "country": "United States", "population": 8800000}, {"id": 5, "name": "Paris", "country": "France", "population": 2100000}];
for(const city of offlineCities)cityLabels.set(cityLabel(city),city);
async function searchCities(query){const terms=query.toLowerCase().split(/[, ]+/).filter(Boolean);return offlineCities.filter(city=>terms.every(term=>cityLabel(city).toLowerCase().includes(term)));}

function attachCityPicker(input) {
  const list = document.createElement('datalist');
  list.id = `${input.id}-cities`;
  input.setAttribute('list', list.id);
  input.after(list);
  let timer;
  let request = 0;
  input.addEventListener('input', () => {
    input.setCustomValidity('');
    clearTimeout(timer);
    const query = input.value.trim();
    const token = ++request;
    if (cityLabels.has(query) || query.length < 2) { list.replaceChildren(); return; }
    timer = setTimeout(async () => {
      try {
        const cities = await searchCities(query);
        if (token !== request || !input.isConnected) return;
        list.replaceChildren(...cities.map(city => { const option = document.createElement('option'); option.value = cityLabel(city); return option; }));
        status.textContent = cities.length ? '' : 'Choose a bundled city: Seoul, London, Berlin, New York, or Paris.';
      } catch {
        if (token === request) status.textContent = 'This offline demo contains only its five bundled cities.';
      }
    }, 350);
  });
}

function addCity(person, current = false, city, from = '', to = '') {
  const id = `${person}-city-${++rowCounter}`;
  const row = document.createElement('div');
  row.className = 'city-row';
  row.dataset.current = String(current);
  row.innerHTML = `<div class="city-row-heading"><label for="${id}">${current ? 'Live now' : 'Lived in'}</label>${current ? '' : '<button type="button" class="remove-city" aria-label="Remove this past city">×</button>'}</div><input class="city-input" id="${id}" placeholder="Choose a city" autocomplete="off" required maxlength="150"><div class="year-fields"><div><label for="${id}-from">From</label><input id="${id}-from" class="year-from" type="number" placeholder="Year" min="1900" max="${now.getFullYear()}" step="1" required></div><div><label for="${id}-to">Until</label><input id="${id}-to" class="year-to" ${current ? 'value="Now" readonly' : `type="number" placeholder="Year" min="1900" max="${now.getFullYear()}" step="1" required`}></div></div>`;
  const history = document.querySelector(`#${person}-history`);
  history.insertBefore(row, current ? null : history.querySelector('[data-current="true"]'));
  const input = row.querySelector('.city-input');
  attachCityPicker(input);
  if (city) { cityLabels.set(cityLabel(city), city); input.value = cityLabel(city); }
  row.querySelector('.year-from').value = from;
  if (!current) row.querySelector('.year-to').value = to;
  row.querySelector('.remove-city')?.addEventListener('click', () => { row.remove(); clearResult(); revision++; });
  return row;
}

function clearResult() {
  document.querySelector('#percentage').textContent = '—';
  document.querySelector('#result-message').textContent = '';
  document.querySelector('#result-detail').textContent = '';
  document.querySelector('#you-love').textContent = '—%';
  document.querySelector('#them-love').textContent = '—%';
  result.classList.remove('updated');
}

function resetHistory() {
  for (const person of ['you', 'them']) {
    document.querySelector(`#${person}-history`).replaceChildren();
    addCity(person, true);
  }
}
resetHistory();
attachCityPicker(document.querySelector('#met-place'));

for (const button of document.querySelectorAll('[data-add]')) button.addEventListener('click', () => { addCity(button.dataset.add).querySelector('input').focus(); clearResult(); revision++; });
document.addEventListener('input', event => { if (event.target.form === form) { event.target.setCustomValidity(''); clearResult(); status.textContent = ''; revision++; } });
document.addEventListener('invalid', event => {
  if (event.target.form !== form) return;
  const details = event.target.closest('details');
  const modal = event.target.closest('dialog');
  if (details) details.open = true;
  if (modal && !modal.open) modal.showModal();
}, true);

function readCity(input) {
  const city = cityLabels.get(input.value.trim());
  if (!city) {
    input.setCustomValidity('Choose a city from the suggestions.');
    input.reportValidity();
    throw new Error('Choose a city from the suggestions so we can use its population.');
  }
  return city;
}

function readPerson(person) {
  return {
    birthYear: Number(form.elements.namedItem(`${person}BirthYear`).value),
    history: [...document.querySelectorAll(`#${person}-history .city-row`)].map(row => {
      const city = readCity(row.querySelector('.city-input'));
      return { id: city.id, name: city.name, population: city.population, from: Number(row.querySelector('.year-from').value), to: row.dataset.current === 'true' ? yearFraction(new Date()) : Number(row.querySelector('.year-to').value) };
    })
  };
}

function formatPercent(probability) {
  if (probability === null) return '—';
  if (probability === 0) return '0';
  const percent = probability * 100;
  if (percent > 99.95 && probability < 1) return '>99.9';
  if (percent < 0.001) return percent.toExponential(1);
  return percent.toFixed(percent < 1 ? 3 : 1).replace(/\.0$/, '');
}

form.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const city = readCity(document.querySelector('#met-place'));
    const model = { you: readPerson('you'), them: readPerson('them'), meeting: { id: city.id, population: city.population, date: dateInput.value }, assumptions: { contactsPerYear: Number(form.elements.contacts.value), datesPerYear: Number(form.elements.dates.value), lastingMatchPercent: Number(form.elements.lasting.value), eligiblePoolPercent: Number(form.elements.pool.value) } };
    const odds = calculateOdds(model);
    const percentage = formatPercent(odds.meetingProbability);
    document.querySelector('#percentage').textContent = percentage;
    document.querySelector('.number').classList.toggle('compact-number', percentage.length > 5);
    document.querySelector('#you-love').textContent = `${formatPercent(odds.you.probability)}%`;
    document.querySelector('#them-love').textContent = `${formatPercent(odds.them.probability)}%`;
    document.querySelector('#result-message').textContent = odds.meetingProbability === null ? 'Add shared time in the meeting city.' : odds.meetingProbability === 0 ? 'No new contacts in this scenario.' : `One in ${Math.round(1 / odds.meetingProbability).toLocaleString('en-US')}.`;
    document.querySelector('#result-detail').textContent = `${city.name} · ${odds.sharedYears.toFixed(1)} shared years · ${city.population.toLocaleString('en-US')} people`;
    status.textContent = '';
    result.classList.remove('updated');
    requestAnimationFrame(() => result.classList.add('updated'));
    if (matchMedia('(max-width: 660px)').matches) result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  } catch (error) { status.textContent = error.message; }
});

document.querySelector('#example').addEventListener('click', async event => {
  const button = event.currentTarget;
  const token = revision;
  button.disabled = true;
  status.textContent = 'Opening bundled demonstration cities…';
  try {
    const queries = ['Seoul, South Korea', 'London, United Kingdom', 'Berlin, Germany', 'New York, United States'];
    const cities = await Promise.all(queries.map(async query => {
      const city = (await searchCities(query))[0];
      if (!city) throw new Error('Could not load the example cities. Please try again.');
      return city;
    }));
    if (revision !== token) return;
    const [seoul, london, berlin, newYork] = cities;
    form.reset();
    for (const input of form.querySelectorAll('input')) input.setCustomValidity('');
    for (const person of ['you', 'them']) document.querySelector(`#${person}-history`).replaceChildren();
    form.elements.youBorn.value = 'Seoul, South Korea';
    form.elements.youBirthYear.value = '1990';
    form.elements.themBorn.value = 'Paris, France';
    form.elements.themBirthYear.value = '1991';
    addCity('you', false, seoul, 1990, 2012);
    addCity('you', false, london, 2012, 2020);
    addCity('you', true, newYork, 2020);
    addCity('them', false, berlin, 1991, 2021);
    addCity('them', true, newYork, 2021);
    document.querySelector('#met-place').value = cityLabel(newYork);
    dateInput.value = '2024-09-14';
    form.requestSubmit();
  } catch (error) { if (revision === token) status.textContent = error.message; }
  finally { button.disabled = false; }
});

document.querySelector('#reset').addEventListener('click', () => {
  revision++;
  form.reset();
  resetHistory();
  for (const input of form.querySelectorAll('input')) input.setCustomValidity('');
  clearResult();
  status.textContent = '';
  document.querySelector('#you-born').focus({ preventScroll: true });
});

const dialog = document.querySelector('#about-dialog');
document.querySelector('#about').addEventListener('click', () => dialog.showModal());
document.querySelector('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) { const b = dialog.getBoundingClientRect(); if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) dialog.close(); } });
