// PDFStart.py embeds inert data in the initial response. Decode each PDF
// only when the regular file loader needs it, then release the encoded text.
function startSharedPDFs() {
  const files = Array.from(
    document.querySelectorAll('script[type="application/pdf"][data-name]'),
    (node) => {
      node.remove();
      return {
        name: node.dataset.name,
        arrayBuffer() {
          const data = bytes(node.textContent);
          node.textContent = '';
          return data.buffer;
        },
      };
    },
  );
  if (files.length === 1) {
    $('redact').click();
    openSharedRedaction(files[0]);
  } else if (files.length === 2) {
    load(files, 0);
  }
}
startSharedPDFs();
