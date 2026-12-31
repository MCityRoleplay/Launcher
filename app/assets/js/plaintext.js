/**
 * Texts that come from outside the launcher: the distribution index, the news, release notes, files and what people type.
 * They are shown as they are written, and never become part of the page.
 */

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }

/**
 * Prepare a text for a piece of HTML, in the page or in an attribute between quotes.
 * 
 * @param {*} text The text. Nothing is written for null and undefined.
 * @returns {string} HTML that shows the text.
 */
exports.escapeHTML = function(text){
    return String(text ?? '').replace(/[&<>"']/g, c => ENTITIES[c])
}

/**
 * Read an HTML document as text, with its lines and lists. Nothing in it is loaded or run.
 * Only for the pages of the launcher, because it needs a DOM.
 * 
 * @param {string} html The document.
 * @returns {string} Its text.
 */
exports.htmlToText = function(html){
    // eslint-disable-next-line no-undef
    const doc = new DOMParser().parseFromString(String(html ?? ''), 'text/html')
    doc.querySelectorAll('script, style, template, noscript').forEach(e => e.remove())
    doc.querySelectorAll('br').forEach(e => e.replaceWith('\n'))
    doc.querySelectorAll('li').forEach(e => e.prepend('\u2022 '))
    doc.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6, tr, pre, blockquote').forEach(e => e.append('\n'))
    return doc.body.textContent.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}
