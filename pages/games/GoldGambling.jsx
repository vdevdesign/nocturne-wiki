window.GoldGambling = function GoldGambling() {
  const [balance, setBalance] = React.useState(null);
  const [wager, setWager] = React.useState(10);
  const [guess, setGuess] = React.useState('heads');
  const [message, setMessage] = React.useState('');
  const [messageIsError, setMessageIsError] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [refreshVersion, setRefreshVersion] = React.useState(0);

  React.useEffect(() => {
    function refresh() {
      setRefreshVersion(version => version + 1);
    }
    window.addEventListener('nocturne-games-refresh', refresh);
    window.addEventListener('nocturne-auth-changed', refresh);
    return () => {
      window.removeEventListener('nocturne-games-refresh', refresh);
      window.removeEventListener('nocturne-auth-changed', refresh);
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    const userId = window.currentUserId;
    if (!userId) {
      setBalance(null);
      return () => { active = false; };
    }

    async function loadBalance() {
      const { data, error } = await sb.from('gold_wallets')
        .select('balance')
        .eq('user_id', userId)
        .maybeSingle();
      if (!active) return;
      if (error) {
        setMessage(error.message);
        setMessageIsError(true);
      } else {
        setBalance(Number(data?.balance || 0));
      }
    }

    loadBalance();
    return () => { active = false; };
  }, [refreshVersion]);

  async function placeWager(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    setMessageIsError(false);
    const { data, error } = await sb.rpc('place_gold_wager', {
      p_wager: Number(wager),
      p_guess: guess
    });
    if (error) {
      setMessage(error.message);
      setMessageIsError(true);
    } else {
      setBalance(Number(data.balance));
      const outcome = data.result === guess
        ? `Correct. You won ${Number(data.net)} gold.`
        : `The coin landed ${data.result}. You lost ${Number(wager)} gold.`;
      setMessage(`${data.result === guess ? 'The coin landed ' + data.result + '. ' : ''}${outcome} Balance: ${Number(data.balance)} gold.`);
    }
    setBusy(false);
  }

  const validWager = Number.isInteger(Number(wager))
    && Number(wager) >= 1
    && Number(wager) <= 100
    && balance !== null
    && Number(wager) <= balance;

  return (
    <div className="games-section gold-gambling" role="region" aria-label="Fortune's Coin">
      <div className="games-section-heading">
        <div>
          <span className="games-kicker">A wager of chance</span>
          <h3>Fortune's Coin</h3>
        </div>
        <div className="gold-balance" aria-live="polite">
          <span>Gold</span>
          <strong>{balance === null ? '—' : balance}</strong>
        </div>
      </div>
      <p className="games-note">Rune Duel victories and Ashborn escapes earn 10 gold each, up to 50 game-win gold per day. Ashborn gold can be claimed once daily. Call heads or tails: a correct call returns your stake plus an equal prize.</p>
      <form className="gold-wager-form" onSubmit={placeWager}>
        <label className="gold-wager-amount">
          <span>Wager</span>
          <input
            className="input-control"
            type="number"
            min="1"
            max="100"
            step="1"
            value={wager}
            onChange={event => setWager(event.target.value)}
            disabled={busy}
          />
        </label>
        <div className="gold-wager-choices" role="group" aria-label="Choose heads or tails">
          {['heads', 'tails'].map(side => (
            <button
              className={`btn btn-secondary gold-wager-choice${guess === side ? ' selected' : ''}`}
              type="button"
              key={side}
              aria-pressed={guess === side}
              onClick={() => setGuess(side)}
              disabled={busy}
            >{side}</button>
          ))}
        </div>
        <button className="btn gold-wager-submit" type="submit" disabled={busy || !validWager}>
          {busy ? 'Flipping…' : `Wager ${Number(wager) || 0} gold`}
        </button>
      </form>
      {message ? <p className={`gold-wager-message${messageIsError ? ' error' : ''}`} role={messageIsError ? 'alert' : 'status'}>{message}</p> : null}
    </div>
  );
};