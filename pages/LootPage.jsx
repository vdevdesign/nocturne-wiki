window.LootPage = function LootPage() {
  const isDM = !!window.currentUserIsDM;
  return h(PageSection, { id: 'loot', eyebrow: 'Treasure & Inventory', title: 'Campaign Loot & Character Inventory', subtitle: 'Party rewards, items, and personal character inventories.' },
    h('div', { className: 'block-card inventory-system' },
      h('header', { className: 'inventory-system-heading' },
        h('div', null,
          h('h3', { style: { marginTop: 0 } }, '🎒 Personal Inventory'),
          h('p', { id: 'inventorySystemSubtitle' }, isDM
            ? 'Everything players see on this page, plus the campaign loot pool below. Use “View inventory for” to look inside any player’s bag.'
            : 'All character items live together here. Add your own items, trade items with another player, or receive campaign loot granted by the DM.')
        ),
        h('div', { className: 'inventory-dm-view', id: 'inventoryDmView', hidden: !isDM },
          h('label', { htmlFor: 'playerInventorySelector' }, 'View inventory for'),
          h('select', { id: 'playerInventorySelector', className: 'input-field', onChange: () => window.loadPlayerPrivateInventory() })
        ),
        h('div', { className: 'inventory-gold-balance', role: 'status', 'aria-label': 'Current gold balance' },
          h('span', null, 'Gold'),
          h('strong', { id: 'inventoryGoldBalance' }, '0')
        )
      ),
      h('div', { className: 'inventory-overview', id: 'inventoryOverview', 'aria-live': 'polite' },
        h('div', { className: 'stat-card inventory-overview-card gold-card' },
          h('span', { className: 'stat-icon', 'aria-hidden': true }, '🪙'),
          h('span', { className: 'stat-copy' }, h('span', { className: 'stat-label' }, 'Gold'), h('span', { className: 'stat-value gold-value', id: 'inventoryStatGold' }, '—'))
        ),
        h('div', { className: 'stat-card inventory-overview-card' },
          h('span', { className: 'stat-icon', 'aria-hidden': true }, '🎒'),
          h('span', { className: 'stat-copy' }, h('span', { className: 'stat-label' }, 'Item stacks'), h('span', { className: 'stat-value', id: 'inventoryStatStacks' }, '—'))
        ),
        h('div', { className: 'stat-card inventory-overview-card' },
          h('span', { className: 'stat-icon', 'aria-hidden': true }, '🧮'),
          h('span', { className: 'stat-copy' }, h('span', { className: 'stat-label' }, 'Total items'), h('span', { className: 'stat-value', id: 'inventoryStatTotal' }, '—'))
        ),
        h('div', { className: 'stat-card inventory-overview-card' },
          h('span', { className: 'stat-icon', 'aria-hidden': true }, '🎁'),
          h('span', { className: 'stat-copy' }, h('span', { className: 'stat-label' }, 'Traded'), h('span', { className: 'stat-value', id: 'inventoryStatTraded' }, '—'))
        )
      ),
      h('div', { className: 'inventory-toolbar' },
        h('div', { className: 'inventory-search' },
          h('label', { htmlFor: 'player-inventory-search' }, 'Find an item'),
          h('input', { id: 'player-inventory-search', className: 'input-field', type: 'search', placeholder: 'Search name, description, or value', onInput: event => window.filterPlayerInventoryCards && window.filterPlayerInventoryCards(event.target.value) })
        )
      ),
      h('div', { id: 'player-private-inventory-list' }, h('p', { className: 'empty-note' }, 'Loading private inventory...'))
    ),
    h('h3', null, 'Campaign Loot Pool'),
    h('div', { id: 'loot-container' }, h('p', { className: 'empty-note' }, 'Loading…'))
  );
};
