// The guide for using a spare Android phone as the phone line: one page, kept whole in phone/guide.html
// (the same file opens from disk, and Envoy serves it too). Public: nothing in it belongs to an install.
import guide from '../../phone/guide.html';

export const phonePage = (product) => guide.replace('<html lang="en">', `<html lang="en" data-product="${product}">`);
