// Disposal guidance per classifier category, following India's four-stream
// segregation rules (wet / dry / sanitary / special care).
// "hazardous" covers glass and metal too, because that is how the classifier's
// training data groups them, so the advice is to handle with care, not panic.
const DISPOSAL_GUIDE = {
  wet: {
    bin: 'Green bin (wet waste)',
    steps: ['Drain excess liquid', 'Keep plastic and wrappers out', 'Compost at home or hand over daily'],
    avoid: 'Do not seal it in a plastic bag.',
  },
  dry: {
    bin: 'Blue bin (dry waste)',
    steps: ['Keep paper and cardboard clean and dry', 'Flatten boxes', 'Hand over to the dry-waste collector or a kabadiwala'],
    avoid: 'Do not mix with food waste. Oily paper cannot be recycled.',
  },
  plastic: {
    bin: 'Blue bin (dry waste, recyclable)',
    steps: ['Empty and rinse the item', 'Let it dry and crush bottles', 'Hand over to a plastic recycler or dry-waste collector'],
    avoid: 'Never burn plastic. It releases toxic fumes.',
  },
  hazardous: {
    bin: 'Separate container (handle with care)',
    steps: ['Wrap broken glass or sharp metal in newspaper and label it', 'Keep batteries, bulbs and chemicals apart', 'Hand over to an authorised collection centre'],
    avoid: 'Do not put it in the wet or dry bin loose.',
  },
};

function getDisposalAdvice(wasteType) {
  return DISPOSAL_GUIDE[String(wasteType || '').toLowerCase()] || null;
}

module.exports = { DISPOSAL_GUIDE, getDisposalAdvice };
