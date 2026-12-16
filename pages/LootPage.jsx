(() => {
  // Drawn here because the coin emoji is silver on many devices.
  const coin = () => h('svg', { className: 'inventory-coin', viewBox: '0 0 32 32', 'aria-hidden': true },
    h('circle', { cx: 16, cy: 16, r: 14, fill: '#f2b92e', stroke: '#8a5a12', strokeWidth: 2 }),
    h('circle', { cx: 16, cy: 16, r: 10, fill: '#ffd761', stroke: '#c48a1c', strokeWidth: 1.5 }),
    h('path', { d: 'M16 9.5l1.9 4.2 4.6.5-3.4 3.1.9 4.5-4-2.3-4 2.3.9-4.5-3.4-3.1 4.6-.5z', fill: '#b57a14' })
  );

  window.LootPage = function LootPage() {
    const isDM = !!window.currentUserIsDM;
    return h(PageSection, { id: 'loot', title: 'Inventory', subtitle: 'What each character carries, and the loot the party has found.' },
      h('div', { className: 'block-card inventory-system' },
        h('header', { className: 'inventory-system-heading' },
          h('div', null,
            h('h3', { id: 'inventoryHeading' }, 'Your items'),
            h('div', { className: 'inventory-dm-view', id: 'inventoryDmView', hidden: !isDM },
              h('label', { htmlFor: 'playerInventorySelector' }, 'Showing'),
              h('select', { id: 'playerInventorySelector', className: 'input-field', onChange: () => window.loadPlayerPrivateInventory() })
            )
          ),
          h('div', { className: 'inventory-gold-balance', role: 'status' },
            coin(),
            h('strong', { id: 'inventoryGoldBalance' }, '—'),
            h('span', null, 'gold')
          )
        ),
        h('div', { className: 'inventory-toolbar' },
          h('input', { id: 'player-inventory-search', className: 'input-field', type: 'search', 'aria-label': 'Search these items', placeholder: 'Search these items', onInput: event => window.filterPlayerInventoryCards(event.target.value) }),
          h('button', { className: 'btn', type: 'button', onClick: () => window.showNewInventoryItemForm() }, 'Add item')
        ),
        h('div', { id: 'player-private-inventory-list' }, h('p', { className: 'empty-note' }, 'Loading items...'))
      ),
      h('h3', null, 'Campaign loot'),
      h('div', { id: 'loot-container' }, h('p', { className: 'empty-note' }, 'Loading loot...'))
    );
  };
})();
