// Page Object окна входа («Личный кабинет») на главной странице.
// Локаторы приватные (начинаются с _), тесты работают только через методы.
const { By } = require('selenium-webdriver');
const BasePage = require('./BasePage');

class LoginPage extends BasePage {
  constructor(driver) {
    super(driver);
    this._emailInput = By.css('#login input[type="email"]'); // текстовое поле
    this._passwordInput = By.css('#login input[type="password"]'); // поле пароля
    this._submitButton = By.xpath("//section[@id='login']//button[.='Войти']"); // кнопка
    this._phoneTab = By.xpath("//section[@id='login']//button[.='По телефону']"); // переключатель способа входа
    this._registerLink = By.linkText('Зарегистрироваться'); // гиперссылка
    this._fieldError = By.css('#login .field-error'); // подсказка под полем
    this._formError = By.css('#login .banner-error'); // сообщение об ошибке от сервера
    this._logoutButton = By.css('.logout-btn'); // кнопка «Выйти» в шапке (видна после входа)
  }

  async open() {
    await super.open('/');
    await this.find(this._submitButton);
  }

  async enterEmail(email) {
    await this.type(this._emailInput, email);
  }

  async enterPassword(password) {
    await this.type(this._passwordInput, password);
  }

  async clickSubmit() {
    await this.click(this._submitButton);
  }

  // заполнить форму и нажать «Войти»
  async login(email, password) {
    await this.enterEmail(email);
    await this.enterPassword(password);
    await this.clickSubmit();
  }

  async getFieldErrors() {
    await this.find(this._fieldError);
    const elements = await this.driver.findElements(this._fieldError);
    const texts = [];
    for (const element of elements) {
      texts.push(await element.getText());
    }
    return texts;
  }

  async getFormError() {
    return this.getText(this._formError);
  }

  async isLoggedIn() {
    return this.exists(this._logoutButton);
  }

  // дождаться кнопки «Выйти» (значит, вход выполнен)
  async waitForLogout() {
    await this.find(this._logoutButton);
  }

  async getRegisterHref() {
    const link = await this.find(this._registerLink);
    return link.getAttribute('href');
  }
}

module.exports = LoginPage;
