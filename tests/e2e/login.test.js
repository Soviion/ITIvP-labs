// Автотесты окна входа: 1 позитивный и 3 негативных сценария.
// Запуск: сначала поднять сервер и клиент, затем  npm test
const { describe, it, before, after, afterEach } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { Builder } = require('selenium-webdriver');
const edge = require('selenium-webdriver/edge');
const LoginPage = require('./pages/LoginPage');
const { BASE_URL, EMAIL, PASSWORD } = require('./config');

describe('Вход в личный кабинет', () => {
  let driver;
  let page;

  before(async () => {
    const options = new edge.Options();
    if (!process.env.HEADED) options.addArguments('--headless=new'); // HEADED=1 - показать окно браузера
    options.addArguments('--window-size=1366,900');
    driver = await new Builder().forBrowser('MicrosoftEdge').setEdgeOptions(options).build();
  });

  after(async () => {
    if (driver) await driver.quit();
  });

  // перед каждым тестом открываем главную (после входа в прошлом тесте нужен чистый localStorage)
  async function openFresh() {
    await driver.get(BASE_URL + '/');
    await driver.executeScript('localStorage.clear(); sessionStorage.clear();');
    page = new LoginPage(driver);
    await page.open();
  }

  // после каждого теста сохраняем скриншот (нужны для отчёта)
  afterEach(async (t) => {
    const image = await driver.takeScreenshot();
    const name = t.name.split(':')[0].replace(/[^\w]/g, '_') + '.png';
    fs.writeFileSync(path.join(__dirname, 'screenshots', name), image, 'base64');
  });

  it('TC-01: вход с верными почтой и паролем (позитивный)', async () => {
    await openFresh();
    await page.login(EMAIL, PASSWORD);
    await page.waitForLogout();
    assert.ok(await page.isLoggedIn(), 'после входа в шапке должна быть кнопка «Выйти»');
  });

  it('TC-02: вход с пустыми полями (негативный)', async () => {
    await openFresh();
    await page.clickSubmit();
    const errors = await page.getFieldErrors();
    assert.deepStrictEqual(errors, ['Введите корректный e-mail', 'Введите пароль']);
    assert.strictEqual(await page.isLoggedIn(), false);
  });

  it('TC-03: вход с почтой неверного формата (негативный)', async () => {
    await openFresh();
    await page.login('not-an-email', 'Qwerty123!');
    const errors = await page.getFieldErrors();
    assert.deepStrictEqual(errors, ['Введите корректный e-mail']);
    assert.strictEqual(await page.isLoggedIn(), false);
  });

  it('TC-04: вход с неверным паролем (негативный)', async () => {
    await openFresh();
    await page.login(EMAIL, 'WrongPassword1!');
    const message = await page.getFormError();
    assert.strictEqual(message, 'Неверная почта, телефон или пароль');
    assert.strictEqual(await page.isLoggedIn(), false);
  });
});
