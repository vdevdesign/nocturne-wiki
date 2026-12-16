// House projects: housemates pool gold for something new in their common room.
// Finished ones are drawn over the painting by CommonRoomScene.jsx.
(() => {
  window.useHouseProjects = function useHouseProjects(houseKey, offline) {
    const [data, setData] = React.useState({ projects: [], gifts: [], balance: 0, error: '' });
    const reload = React.useCallback(async () => {
      if (offline) return;
      const [projects, gifts, wallet] = await Promise.all([
        sb.from('house_projects').select('*').order('sort'),
        sb.from('house_project_gifts').select('*').eq('house', houseKey).order('id'),
        sb.from('gold_wallets').select('balance').eq('user_id', window.currentUserId).maybeSingle()
      ]);
      const error = projects.error || gifts.error;
      setData({
        projects: projects.data || [], gifts: gifts.data || [], balance: wallet.data?.balance || 0,
        error: !error ? '' : ['42P01', 'PGRST205'].includes(error.code)
          ? 'House projects are not set up yet. The DM needs to run supabase-gold-market.sql in the Supabase SQL editor.'
          : `House projects could not load: ${error.message}`
      });
    }, [houseKey, offline]);
    React.useEffect(() => {
      setData({ projects: [], gifts: [], balance: 0, error: '' });
      reload();
      if (offline) return undefined;
      const channel = sb.channel(`house-projects-${houseKey}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'house_project_gifts' }, reload)
        .subscribe();
      return () => sb.removeChannel(channel);
    }, [reload]);
    const projects = data.projects.map(project => {
      const gifts = data.gifts.filter(gift => gift.project_id === project.id);
      const raised = gifts.reduce((sum, gift) => sum + gift.amount, 0);
      const givers = {};
      gifts.forEach(gift => { givers[gift.player_name] = (givers[gift.player_name] || 0) + gift.amount; });
      return { ...project, raised, left: Math.max(0, project.cost - raised), done: raised >= project.cost, givers: Object.entries(givers).sort((a, b) => b[1] - a[1]) };
    });
    return { ...data, projects, reload };
  };

  function Project({ project, houseKey, balance, dm, reload }) {
    const [amount, setAmount] = React.useState('10');
    const [busy, setBusy] = React.useState(false);
    const [message, setMessage] = React.useState(null);
    const gift = Math.min(Math.floor(Number(amount)) || 0, project.left);

    async function give(event) {
      event.preventDefault();
      setBusy(true);
      const { data, error } = await sb.rpc('give_to_house_project', { p_project_id: project.id, p_amount: gift });
      setMessage(error ? { isError: true, text: error.message } : { text: data.finished ? 'Finished! Close this window to see it.' : `You gave ${data.given} gold.` });
      await reload();
      setBusy(false);
    }

    return (
      <article className="hp-project">
        <div className="hp-picture"><img className={project.done ? '' : 'unfinished'} src={`assets/common-rooms/project-${project.id}-${houseKey}.png`} alt="" /></div>
        <div>
          <h4>{project.name}</h4>
          <p>{project.blurb}</p>
          <div className="cr-bar" role="progressbar" aria-label={`Gold raised for ${project.name}`} aria-valuemin="0" aria-valuemax={project.cost} aria-valuenow={Math.min(project.raised, project.cost)}><i style={{ width: `${Math.min(100, project.raised / project.cost * 100)}%` }} /></div>
          <p className="cr-hint">{project.done ? 'Finished' : `${project.raised} of ${project.cost} gold`}{project.givers.length ? `. Thanks to ${project.givers.map(([name, total]) => `${name} (${total})`).join(', ')}.` : ''}</p>
          {!project.done && !dm ? (
            <form onSubmit={give}>
              <input type="number" min="1" value={amount} aria-label={`Gold to give to ${project.name}`} onChange={event => setAmount(event.target.value)} />
              <button className="cr-button" type="submit" disabled={busy || gift < 1 || gift > balance}>{busy ? 'Giving...' : gift > balance ? 'Not enough gold' : `Give ${gift} gold`}</button>
            </form>
          ) : null}
          {message ? <p className={message.isError ? 'cr-error' : 'cr-message'} role="status">{message.text}</p> : null}
        </div>
      </article>
    );
  }

  window.HouseProjects = function HouseProjects({ houseKey, dm, store }) {
    if (store.error) return <p className="cr-error" role="alert">{store.error}</p>;
    return (
      <div>
        <p className="cr-hint">{dm ? 'Housemates pool gold here. You can look, but only they can give.' : `Pool gold with your housemates. Gifts cannot be taken back. You have ${store.balance} gold.`}</p>
        {store.projects.map(project => <Project key={project.id} project={project} houseKey={houseKey} balance={store.balance} dm={dm} reload={store.reload} />)}
        {!store.projects.length ? <p className="cr-empty">Unrolling the plans...</p> : null}
      </div>
    );
  };
})();
