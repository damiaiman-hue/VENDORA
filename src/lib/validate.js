// Form checks shared by every form. Each returns an error message, or '' when the value is fine.
export const cleanPhone = (v = '') => v.replace(/[\s\-()]/g, '')
export const emailError = (v = '') => (!v.trim() ? 'Enter your email address.' : /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'That email does not look right. Check for typos, for example name@example.com.')
export const phoneError = (v = '', what = 'phone number') => (!v.trim() ? `Enter your ${what}.` : /^(\+?6)?01\d{8,9}$/.test(cleanPhone(v)) ? '' : `Enter a Malaysian mobile number for your ${what}, for example 012-345 6789.`)
export const passwordError = (v = '') => (!v ? 'Choose a password.' : v.length < 8 ? 'Use at least 8 characters.' : !/[A-Za-z]/.test(v) || !/\d/.test(v) ? 'Use at least one letter and one number.' : '')
export const nameError = (v = '', what = 'name') => (v.trim().length < 2 ? `Enter your ${what}.` : v.trim().length > 80 ? `That ${what} is too long.` : '')
export const priceError = (v) => (v === '' || v == null ? 'Enter a price.' : !(Number(v) > 0) ? 'The price must be more than RM 0.' : Number(v) > 999 ? 'That price looks too high.' : '')
export const qtyError = (v, what = 'quantity') => (v === '' || v == null ? `Enter the ${what}.` : !(Number(v) >= 0) ? `The ${what} cannot be negative.` : '')
export const minutesError = (v, lo, hi) => (!(Number(v) >= lo && Number(v) <= hi) ? `Enter a number of minutes between ${lo} and ${hi}.` : '')
export const hasErrors = (e) => Object.values(e).some(Boolean)
// Receipt photos: images only, up to 8 MB before we shrink them.
export const imageError = (file) => (!file ? '' : !file.type.startsWith('image/') ? 'Choose a photo or screenshot (JPG or PNG).' : file.size > 8 * 1024 * 1024 ? 'That photo is too large. Choose one under 8 MB.' : '')
