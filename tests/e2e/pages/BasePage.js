// Базовый класс для всех страниц (Page Object).
// Здесь общие действия с элементами и явные ожидания, чтобы не повторять их в каждой странице.
const { until } = require('selenium-webdriver');
const { BASE_URL, TIMEOUT } = require('../config');

class BasePage {
  constructor(driver) {
    this.driver = driver;
  }

  // открыть страницу сайта по пути, например open('/')
  async open(urlPath) {
    await this.driver.get(BASE_URL + urlPath);
  }

  // дождаться, пока элемент появится на странице
  async find(locator) {
    const element = await this.driver.wait(until.elementLocated(locator), TIMEOUT);
    await this.driver.wait(until.elementIsVisible(element), TIMEOUT);
    return element;
  }

  // есть ли элемент на странице прямо сейчас (без ожидания)
  async exists(locator) {
    const found = await this.driver.findElements(locator);
    return found.length > 0;
  }

  // текстовое поле: очистить и ввести текст
  async type(locator, text) {
    const element = await this.find(locator);
    await element.clear();
    await element.sendKeys(text);
  }

  async click(locator) {
    const element = await this.find(locator);
    await element.click();
  }

  async getText(locator) {
    const element = await this.find(locator);
    return element.getText();
  }
}

module.exports = BasePage;
