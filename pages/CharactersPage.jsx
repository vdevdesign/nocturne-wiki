window.CharactersPage = function CharactersPage() {
  return h(PageSection, { id: 'characters', title: 'Players', subtitle: 'Choose a player to read their full bio.' },
    h('div', { id: 'character-cards-container' }, h('p', { className: 'empty-note' }, 'Loading...'))
  );
};
