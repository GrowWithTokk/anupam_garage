import { garageApi } from "./api.js";

const header = document.getElementById('header');
const menuToggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav');
const bookingModal = document.getElementById('bookingModal');
const toast = document.getElementById('toast');
const searchPanel = document.getElementById('searchPanel');
const searchInput = document.getElementById('searchInput');
let toastTimer;

function readWishlist() {
  try {
    const savedWishlist = JSON.parse(localStorage.getItem('anupamGarageWishlist'));
    return Array.isArray(savedWishlist)
      ? savedWishlist.filter(item => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

let wishlist = readWishlist();

window.addEventListener('scroll', () => {
  header.classList.toggle('fixed', window.scrollY > 80);
});

menuToggle.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
});

document.querySelectorAll('.nav a').forEach(link => {
  link.addEventListener('click', () => {
    nav.classList.remove('open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Open menu');
  });
});

const sections = [...document.querySelectorAll('main section[id]')];
const navLinks = [...document.querySelectorAll('.nav a')];
const sectionObserver = new IntersectionObserver(entries => {
  const visible = entries
    .filter(entry => entry.isIntersecting)
    .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
  if (!visible) return;

  navLinks.forEach(link => {
    link.classList.toggle('active', link.getAttribute('href') === `#${visible.target.id}`);
  });
}, { rootMargin: '-25% 0px -55%', threshold: [0.05, 0.25, 0.5] });
sections.forEach(section => sectionObserver.observe(section));

document.querySelectorAll('[data-open-booking]').forEach(button => {
  button.addEventListener('click', () => openBooking(button.dataset.service));
});

function openBooking(service) {
  if (service) document.getElementById('serviceSelect').value = service;
  bookingModal.classList.add('open');
  bookingModal.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
  bookingModal.querySelector('input').focus();
}

bookingModal.querySelector('.modal-close').addEventListener('click', closeBooking);
bookingModal.addEventListener('click', event => {
  if (event.target === bookingModal) closeBooking();
});

function closeBooking() {
  bookingModal.classList.remove('open');
  bookingModal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
}

document.getElementById('bookingForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector('button[type="submit"]');
  const booking = Object.fromEntries(new FormData(form).entries());
  submitButton.disabled = true;
  try {
    await garageApi.submitBooking(booking);
    window.dispatchEvent(new CustomEvent('garage:booking-request', { detail: booking }));
    closeBooking();
    form.reset();
    showToast('Booking request sent. Our team will contact you.');
  } catch (error) {
    showToast(error.message);
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelectorAll('.category').forEach(button => {
  button.addEventListener('click', () => {
    searchInput.value = '';
    document.querySelectorAll('.category').forEach(item => {
      item.classList.toggle('active', item === button);
    });
    applyFilters();
  });
});

function initializeWishlistButtons(root = document) {
  root.querySelectorAll('.heart:not([data-wishlist-ready])').forEach(button => {
    const productName = button.closest('.product-card').querySelector('h3').textContent.trim();
    button.dataset.wishlistReady = 'true';
    button.classList.toggle('active', wishlist.includes(productName));
    button.textContent = wishlist.includes(productName) ? '♥' : '♡';
    button.setAttribute('aria-pressed', String(wishlist.includes(productName)));
    button.setAttribute('aria-label', wishlist.includes(productName) ? 'Remove from wishlist' : 'Add to wishlist');

    button.addEventListener('click', () => {
    const isWishlisted = wishlist.includes(productName);
    wishlist = isWishlisted
      ? wishlist.filter(item => item !== productName)
      : [...wishlist, productName];
    try {
      localStorage.setItem('anupamGarageWishlist', JSON.stringify(wishlist));
    } catch {
      showToast('Could not save your wishlist in this browser.');
    }

    button.classList.toggle('active', !isWishlisted);
    button.textContent = isWishlisted ? '♡' : '♥';
    button.setAttribute('aria-pressed', String(!isWishlisted));
    button.setAttribute('aria-label', isWishlisted ? 'Add to wishlist' : 'Remove from wishlist');
    });
  });
}

initializeWishlistButtons();

document.getElementById('searchButton').addEventListener('click', () => {
  searchPanel.classList.add('open');
  searchPanel.setAttribute('aria-hidden', 'false');
  searchInput.focus();
});

document.getElementById('closeSearch').addEventListener('click', closeSearch);

function closeSearch() {
  searchPanel.classList.remove('open');
  searchPanel.setAttribute('aria-hidden', 'true');
}

function applyFilters() {
  const term = searchInput.value.trim().toLowerCase();
  const category = document.querySelector('.category.active').dataset.category;
  let productMatches = 0;
  let serviceMatches = 0;

  document.querySelectorAll('.product-card').forEach(card => {
    const categoryMatches = category === 'All' || card.dataset.category === category;
    const textMatches = !term || card.textContent.toLowerCase().includes(term);
    const match = categoryMatches && textMatches;
    card.classList.toggle('hidden', !match);
    if (match) productMatches += 1;
  });

  document.querySelectorAll('.service-card').forEach(card => {
    const match = !term || card.textContent.toLowerCase().includes(term);
    card.classList.toggle('hidden', !match);
    if (match) serviceMatches += 1;
  });

  return { productMatches, serviceMatches };
}

searchInput.addEventListener('input', () => {
  document.querySelectorAll('.category').forEach(button => {
    button.classList.toggle('active', button.dataset.category === 'All');
  });
  applyFilters();
});
searchInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    const term = searchInput.value.trim();
    const { productMatches, serviceMatches } = applyFilters();
    closeSearch();
    const destination = productMatches ? 'parts' : 'services';
    document.getElementById(destination).scrollIntoView({ behavior: 'smooth' });
    const matches = productMatches + serviceMatches;
    showToast(term ? `${matches} result${matches === 1 ? '' : 's'} found for "${term}"` : 'Showing all auto parts and services');
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    closeBooking();
    closeSearch();
  }
});

function safeProductImageUrl(value) {
  if (typeof value !== 'string') return '';
  if (value.startsWith('assets/')) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderShopProducts(products) {
  const grid = document.getElementById('products-grid');
  grid.replaceChildren();
  if (!products.length) {
    const emptyMessage = makeElement('p', 'no-products', 'The owner has not listed any parts yet.');
    emptyMessage.setAttribute('role', 'status');
    grid.append(emptyMessage);
    return;
  }

  products.forEach(product => {
    const card = makeElement('article', 'product-card');
    card.dataset.category = product.category;

    if (product.badge) {
      const badge = makeElement('div', 'product-badge', product.badge);
      if (product.badge.toLowerCase() === 'popular') badge.classList.add('orange');
      if (product.badge.toLowerCase() === 'new') badge.classList.add('blue');
      card.append(badge);
    }

    const heart = makeElement('button', 'heart', '♡');
    heart.type = 'button';
    heart.setAttribute('aria-label', 'Add to wishlist');
    heart.setAttribute('aria-pressed', 'false');
    card.append(heart);

    const imageWrap = makeElement('div', 'product-image');
    const imageUrl = safeProductImageUrl(product.image_url);
    if (imageUrl) {
      const image = makeElement('img');
      image.src = imageUrl;
      image.alt = product.image_alt || product.name;
      image.loading = 'lazy';
      imageWrap.append(image);
    } else {
      imageWrap.setAttribute('aria-label', 'Product image not provided');
    }
    card.append(imageWrap);

    const info = makeElement('div', 'product-info');
    info.append(makeElement('span', '', product.category));
    info.append(makeElement('h3', '', product.name));
    const price = makeElement('p', 'price', `₹${Number(product.price).toLocaleString('en-IN')}`);
    if (product.original_price && Number(product.original_price) > Number(product.price)) {
      price.append(makeElement('del', '', `₹${Number(product.original_price).toLocaleString('en-IN')}`));
    }
    info.append(price);

    const stock = Number(product.stock_quantity);
    const stockLabel = stock > 0 ? `In stock at shop · ${stock} available` : 'Currently out of stock at shop';
    const stockElement = makeElement('p', `stock-status${stock > 0 ? ' in-stock' : ' out-of-stock'}`, stockLabel);
    info.append(stockElement);

    const visit = makeElement('a', 'btn btn-primary product-visit',
      stock > 0 ? 'Buy in person at shop →' : 'Ask shop about restock →');
    visit.href = '#shop-location';
    info.append(visit);
    card.append(info);
    grid.append(card);
  });
  initializeWishlistButtons(grid);
  applyFilters();
}

async function loadShopDetails() {
  const statusElement = document.getElementById('shopStatus');
  try {
    const settings = await garageApi.getShopSettings();
    statusElement.textContent = settings.is_open ? 'Open now · open every day' : 'Closed now · open every day';
    statusElement.classList.toggle('is-open', settings.is_open);
    statusElement.classList.toggle('is-closed', !settings.is_open);

    if (settings.address) document.getElementById('shopAddress').textContent = settings.address;
    const mapLink = document.getElementById('directionsLink');
    if (settings.map_url) {
      const directionsUrl = new URL(settings.map_url);
      if (directionsUrl.protocol === 'https:' || directionsUrl.protocol === 'http:') {
        mapLink.href = directionsUrl.href;
        mapLink.hidden = false;
      }
    }

  } catch (error) {
    statusElement.textContent = 'Shop status unavailable · call before visiting';
    statusElement.classList.add('is-unknown');
    console.error('Could not load live garage status and location:', error);
  }

  try {
    const products = await garageApi.listPublicProducts();
    renderShopProducts(products);
  } catch (error) {
    document.querySelectorAll('[data-stock]').forEach(stock => {
      stock.textContent = 'Stock status unavailable · please call before visiting';
    });
    console.error('Could not load live product availability:', error);
  }
}

const welcomeModal = document.getElementById('welcomeModal');
const welcomeForm = document.getElementById('welcomeForm');
const welcomeStatus = document.getElementById('welcomeStatus');

function closeWelcome(name = '') {
  if (name) document.getElementById('welcomeName').textContent = `, ${name}`;
  welcomeModal.classList.remove('open');
  welcomeModal.setAttribute('aria-hidden', 'true');
  sessionStorage.setItem('anupamGarageWelcomeSeen', 'true');
  launchFlowerShower();
}

function launchFlowerShower() {
  const container = document.getElementById('welcomeFlowers');
  const flowers = ['✿', '❀', '✽'];
  for (let index = 0; index < 28; index += 1) {
    const petal = document.createElement('span');
    petal.className = 'falling-flower';
    petal.textContent = flowers[index % flowers.length];
    petal.style.left = `${Math.random() * 100}%`;
    petal.style.animationDelay = `${Math.random() * 1.1}s`;
    petal.style.setProperty('--drift', `${Math.round(Math.random() * 160 - 80)}px`);
    container.append(petal);
    setTimeout(() => petal.remove(), 3900);
  }
}

document.getElementById('welcomeSkip').addEventListener('click', () => closeWelcome());
welcomeForm.addEventListener('submit', async event => {
  event.preventDefault();
  const name = new FormData(welcomeForm).get('name').trim();
  if (!name) {
    closeWelcome();
    return;
  }

  const submitButton = welcomeForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  welcomeStatus.textContent = 'Sharing your name…';
  try {
    await garageApi.submitGreeting(name);
    closeWelcome(name);
  } catch (error) {
    welcomeStatus.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

if (!sessionStorage.getItem('anupamGarageWelcomeSeen')) {
  welcomeModal.classList.add('open');
  welcomeModal.setAttribute('aria-hidden', 'false');
  document.getElementById('visitorName').focus();
  launchFlowerShower();
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

const dateInput = document.querySelector('input[name="date"]');
const today = new Date();
const localToday = new Date(today.getTime() - today.getTimezoneOffset() * 60000);
dateInput.min = localToday.toISOString().split('T')[0];

loadShopDetails();
window.setInterval(() => {
  if (!document.hidden) loadShopDetails();
}, 60000);
