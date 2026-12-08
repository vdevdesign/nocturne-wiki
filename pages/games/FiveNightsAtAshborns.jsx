window.FiveNightsAtAshborns = function FiveNightsAtAshborns() {
  const classes = {
    fighter: { name: 'Fighter', role: 'Hold the line', ability: 'Shield bash', color: '#d8b15e' },
    rogue: { name: 'Rogue', role: 'Move unseen', ability: 'Shadowstep', color: '#77b7a2' },
    wizard: { name: 'Wizard', role: 'Bend the light', ability: 'Glamour', color: '#8fa9dc' }
  };
  const canvasRef = React.useRef(null);
  const [pickedClass, setPickedClass] = React.useState('rogue');
  const [status, setStatus] = React.useState('ready');
  const [alertLevel, setAlertLevel] = React.useState(0);
  const [hidden, setHidden] = React.useState(false);
  const [nearbyHideout, setNearbyHideout] = React.useState(false);
  const [camera, setCamera] = React.useState('off');
  const [power, setPower] = React.useState(100);
  const [message, setMessage] = React.useState('Find the front door. Stay out of the family’s way.');
  const cameraRef = React.useRef(camera);

  React.useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!context) return undefined;

    const tile = 32;
    const map = [
      '####################',
      '#........#.........#',
      '#........#.........#',
      '#........#.........#',
      '#..................#',
      '#........#.........#',
      '#........#.........#',
      '#........#.........#',
      '#........#.........#',
      '#........#.........#',
      '####################'
    ];
    const hideouts = [{ x: 3.5, y: 2.5 }, { x: 6.5, y: 8.5 }, { x: 13.5, y: 2.5 }, { x: 15.5, y: 8.5 }];
    const player = { x: 1.5, y: 5.5, hidden: false, invisibleUntil: 0, stunnedUntil: 0 };
    const guards = [
      { x: 4.5, y: 3.5, route: [{ x: 4.5, y: 3.5 }, { x: 7.5, y: 3.5 }, { x: 7.5, y: 7.5 }, { x: 4.5, y: 7.5 }], target: 1, speed: 0.82, mode: 'seek', pauseUntil: 0, tint: '#d48c67' },
      { x: 13.5, y: 4.5, route: [{ x: 13.5, y: 4.5 }, { x: 17.5, y: 4.5 }, { x: 17.5, y: 7.5 }, { x: 13.5, y: 7.5 }], target: 1, speed: 0.9, mode: 'seek', pauseUntil: 0, tint: '#b67c62' }
    ];
    const keys = new Set();
    const cameraFeeds = {
      west: { label: 'WEST HALL', x: 32, y: 48, width: 256, height: 256 },
      foyer: { label: 'FOYER', x: 256, y: 112, width: 128, height: 128 },
      east: { label: 'EAST HALL', x: 352, y: 48, width: 256, height: 256 }
    };
    const blackoutWings = {
      west: { label: 'WEST WING', x: 32, y: 32, width: 256, height: 288 },
      east: { label: 'EAST WING', x: 320, y: 32, width: 288, height: 288 }
    };
    function getBlackout(time) {
      const id = Math.floor(time / 7) % 2 === 0 ? 'west' : 'east';
      return blackoutWings[id];
    }
    function nextGuardStep(guard) {
      const start = { x: Math.floor(guard.x), y: Math.floor(guard.y) };
      const goal = { x: Math.floor(player.x), y: Math.floor(player.y) };
      if (start.x === goal.x && start.y === goal.y) return { x: player.x, y: player.y };

      const queue = [{ ...start, firstStep: null }];
      const visited = new Set([`${start.x},${start.y}`]);
      const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let index = 0; index < queue.length; index += 1) {
        const current = queue[index];
        for (const [stepX, stepY] of directions) {
          const next = { x: current.x + stepX, y: current.y + stepY };
          const key = `${next.x},${next.y}`;
          if (visited.has(key) || map[next.y]?.[next.x] !== '.') continue;
          const firstStep = current.firstStep || next;
          if (next.x === goal.x && next.y === goal.y) {
            return { x: firstStep.x + 0.5, y: firstStep.y + 0.5 };
          }
          visited.add(key);
          queue.push({ ...next, firstStep });
        }
      }
      return null;
    }
    const now = () => performance.now() / 1000;
    let alert = 0;
    let powerLevel = 100;
    let lastTime = now();
    let lastHudUpdate = 0;
    let animationFrame = 0;
    let interactionLock = false;
    let abilityLock = false;
    let running = status === 'playing';

    function pixelSprite(x, y, pattern, palette, pixelSize = 4) {
      pattern.forEach((row, rowIndex) => [...row].forEach((value, columnIndex) => {
        const color = palette[Number(value)];
        if (color) {
          context.fillStyle = color;
          context.fillRect(Math.round(x + columnIndex * pixelSize), Math.round(y + rowIndex * pixelSize), pixelSize, pixelSize);
        }
      }));
    }

    function drawScene(time) {
      context.fillStyle = '#171a22';
      context.fillRect(0, 0, canvas.width, canvas.height);
      for (let row = 0; row < map.length; row += 1) {
        for (let column = 0; column < map[row].length; column += 1) {
          const x = column * tile;
          const y = row * tile;
          if (map[row][column] === '#') {
            context.fillStyle = '#373943';
            context.fillRect(x, y, tile, tile);
            context.fillStyle = '#50515a';
            context.fillRect(x, y, tile, 4);
            context.fillStyle = '#292b34';
            context.fillRect(x + 3, y + 8, 2, 18);
            context.fillRect(x + 27, y + 8, 2, 18);
          } else {
            context.fillStyle = (row + column) % 2 ? '#6d665c' : '#746d62';
            context.fillRect(x, y, tile, tile);
            context.fillStyle = 'rgba(38, 35, 38, 0.22)';
            context.fillRect(x, y + 30, tile, 2);
            if (row === 0 || column === 0) continue;
            if ((row === 2 || row === 8) && column % 2 === 0) {
              context.fillStyle = '#9b8a76';
              context.fillRect(x + 5, y + 5, 22, 22);
              context.fillStyle = '#715b54';
              context.fillRect(x + 8, y + 8, 16, 16);
              context.fillStyle = '#c9ac71';
              context.fillRect(x + 14, y + 8, 3, 16);
            }
          }
        }
      }

      // The foyer rug and fireplace anchor the mansion's two connected wings.
      context.fillStyle = '#753f43';
      context.fillRect(32, 144, 256, 64);
      context.fillStyle = '#aa735a';
      context.fillRect(40, 152, 240, 48);
      context.fillStyle = '#753f43';
      context.fillRect(48, 160, 224, 32);
      context.fillStyle = '#8d4e3d';
      context.fillRect(276, 45, 8, 76);
      context.fillRect(280, 49, 16, 68);
      context.fillStyle = '#d48549';
      context.fillRect(284, 67, 8, 32);
      context.fillStyle = '#f2c56b';
      context.fillRect(288, 76, 4, 17);

      hideouts.forEach((spot, index) => {
        const x = spot.x * tile - 14;
        const y = spot.y * tile - 12;
        context.fillStyle = '#392f2d';
        context.fillRect(x, y + 7, 28, 19);
        context.fillStyle = '#75543e';
        context.fillRect(x + 2, y + 2, 24, 18);
        context.fillStyle = '#a3784c';
        context.fillRect(x + 4, y + 4, 20, 4);
        context.fillStyle = '#493a36';
        context.fillRect(x + 12, y + 8, 4, 10);
        context.fillStyle = '#d0ab65';
        context.fillRect(x + 13, y + 12, 2, 3);
        if (index === 0 || index === 3) {
          context.fillStyle = '#4d624d';
          context.fillRect(x - 7, y + 3, 5, 17);
          context.fillRect(x - 11, y + 7, 5, 8);
        }
      });

      // A family portrait and the front-door glow make the route readable.
      context.fillStyle = '#342d31';
      context.fillRect(555, 108, 36, 48);
      context.fillStyle = '#bf9a61';
      context.fillRect(559, 112, 28, 40);
      context.fillStyle = '#5c4c48';
      context.fillRect(563, 116, 20, 32);
      context.fillStyle = '#dbbd81';
      context.fillRect(569, 121, 8, 8);
      context.fillStyle = '#553d3a';
      context.fillRect(570, 130, 7, 15);
      context.fillStyle = '#d9b06a';
      context.fillRect(590, 145, 32, 62);
      context.fillStyle = '#593d34';
      context.fillRect(594, 149, 24, 54);
      context.fillStyle = '#e2c888';
      context.fillRect(612, 175, 3, 3);
      context.fillStyle = `rgba(248, 197, 107, ${0.08 + Math.sin(time * 3) * 0.035})`;
      context.fillRect(576, 140, 64, 80);

      guards.forEach(guard => {
        const gx = guard.x * tile - 16;
        const gy = guard.y * tile - 16;
        context.fillStyle = 'rgba(30, 20, 24, 0.3)';
        context.fillRect(gx + 5, gy + 27, 24, 5);
        pixelSprite(gx, gy, ['..11..11', '.111111.', '00122100', '01133110', '01111110', '.122221.', '.1.11.1.', '11....11'], {
          0: null, 1: guard.tint, 2: '#493b3a', 3: '#f1cb83'
        });
        context.fillStyle = '#303947';
        context.fillRect(gx + 8, gy + 23, 16, 7);
        if (guard.mode === 'search') {
          context.fillStyle = '#f0d596';
          context.font = 'bold 16px monospace';
          context.fillText('?', gx + 12, gy - 3);
        }
      });

      const avatar = classes[pickedClass];
      const px = player.x * tile - 16;
      const py = player.y * tile - 16;
      if (player.hidden) {
        context.fillStyle = 'rgba(18, 19, 26, 0.86)';
        context.fillRect(px - 8, py + 4, 48, 30);
        context.fillStyle = '#c9aa71';
        context.fillRect(px + 11, py + 13, 3, 3);
        context.fillRect(px + 20, py + 13, 3, 3);
      } else {
        context.fillStyle = 'rgba(30, 20, 24, 0.3)';
        context.fillRect(px + 5, py + 27, 24, 5);
        pixelSprite(px, py, ['...11...', '..1111..', '..1221..', '.122221.', '.133331.', '..3333..', '..3..3..', '.33..33.'], {
          1: '#d8b68c', 2: '#55463f', 3: avatar.color
        });
      }

      if (running) {
        guards.forEach(guard => {
          if (player.hidden || player.invisibleUntil > time || guard.stunnedUntil > time) return;
          const distance = Math.hypot(player.x - guard.x, player.y - guard.y);
          if (distance < 3.1) {
            context.fillStyle = `rgba(208, 75, 58, ${Math.max(0.06, 0.16 - distance * 0.035)})`;
            context.beginPath();
            context.arc(guard.x * tile, guard.y * tile, 3.1 * tile, 0, Math.PI * 2);
            context.fill();
          }
        });
      }

      const blackout = getBlackout(time);
      context.fillStyle = 'rgba(7, 9, 15, 0.82)';
      context.fillRect(blackout.x, blackout.y, blackout.width, blackout.height);
      context.fillStyle = '#d7bd77';
      context.font = 'bold 11px monospace';
      context.fillText(`LIGHTS OUT: ${blackout.label}`, 12, 340);

      const activeFeed = cameraFeeds[cameraRef.current];
      if (activeFeed) {
        context.fillStyle = 'rgba(7, 10, 14, 0.72)';
        context.beginPath();
        context.rect(0, 0, canvas.width, canvas.height);
        context.rect(activeFeed.x, activeFeed.y, activeFeed.width, activeFeed.height);
        context.fill('evenodd');
        context.strokeStyle = '#e3c36f';
        context.lineWidth = 3;
        context.strokeRect(activeFeed.x, activeFeed.y, activeFeed.width, activeFeed.height);
        context.fillStyle = 'rgba(166, 187, 151, 0.16)';
        context.fillRect(activeFeed.x + 3, activeFeed.y + 3, activeFeed.width - 6, activeFeed.height - 6);
        context.fillStyle = 'rgba(220, 230, 215, 0.07)';
        for (let scanY = 0; scanY < canvas.height; scanY += 4) context.fillRect(0, scanY, canvas.width, 1);
        context.fillStyle = '#f0d596';
        context.font = 'bold 12px monospace';
        context.fillText(`CAM 0${Object.keys(cameraFeeds).indexOf(cameraRef.current) + 1} / ${activeFeed.label}`, 12, 20);
        context.fillStyle = '#e58b71';
        context.fillRect(617, 10, 7, 7);
      }
    }

    function drawFrame(time) {
      const frameTime = time / 1000;
      drawScene(frameTime);
      if (!running) return;

      const delta = Math.min(0.05, frameTime - lastTime);
      lastTime = frameTime;
      const speed = keys.has('shift') ? 3.1 : 2.25;
      let dx = 0;
      let dy = 0;
      if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
      if (keys.has('arrowright') || keys.has('d')) dx += 1;
      if (keys.has('arrowup') || keys.has('w')) dy -= 1;
      if (keys.has('arrowdown') || keys.has('s')) dy += 1;
      if (dx || dy) {
        const magnitude = Math.hypot(dx, dy);
        dx = (dx / magnitude) * speed * delta;
        dy = (dy / magnitude) * speed * delta;
        if (player.hidden) setHidden(false);
        player.hidden = false;
        const nextX = Math.max(1.3, Math.min(18.65, player.x + dx));
        const nextY = Math.max(1.3, Math.min(9.65, player.y + dy));
        if (map[Math.floor(player.y)]?.[Math.floor(nextX)] === '.') player.x = nextX;
        if (map[Math.floor(nextY)]?.[Math.floor(player.x)] === '.') player.y = nextY;
      }

      const nearSpot = hideouts.some(spot => Math.hypot(player.x - spot.x, player.y - spot.y) < 1.15);
      if (nearSpot !== nearbyHideout) setNearbyHideout(nearSpot);
      if (!interactionLock && keys.has('e')) {
        interactionLock = true;
        if (player.hidden) {
          player.hidden = false;
          setHidden(false);
        } else if (nearSpot) {
          player.hidden = true;
          setHidden(true);
          setMessage('They stop to search for four seconds. Leave cover before the footsteps start again.');
        }
      }
      if (!keys.has('e')) interactionLock = false;

      if (!abilityLock && keys.has(' ')) {
        abilityLock = true;
        const timeNow = now();
        if (pickedClass === 'fighter') {
          const target = guards.find(guard => Math.hypot(player.x - guard.x, player.y - guard.y) < 1.8);
          if (target) {
            target.stunnedUntil = timeNow + 2.5;
            setMessage('Shield bash! You have a moment to move.');
          } else setMessage('No one is close enough to bash.');
        } else if (pickedClass === 'rogue') {
          player.x = Math.min(18.65, player.x + (dx >= 0 ? 2.2 : -2.2));
          if (player.hidden) setHidden(false);
          player.hidden = false;
          alert = Math.max(0, alert - 22);
          setMessage('Shadowstep! You vanish across the floorboards.');
        } else {
          player.invisibleUntil = timeNow + 2.8;
          setMessage('Glamour holds for a few seconds. Keep moving.');
        }
      }
      if (!keys.has(' ')) abilityLock = false;

      const currentTime = now();
      guards.forEach(guard => {
        if (guard.stunnedUntil > currentTime) return;
        if (player.hidden) {
          if (guard.mode === 'seek') {
            guard.mode = 'search';
            guard.pauseUntil = currentTime + 4;
          }
          if (guard.mode === 'search' && currentTime < guard.pauseUntil) return;
          if (guard.mode === 'search') guard.mode = 'patrol';
        } else {
          guard.mode = 'seek';
          const nextStep = nextGuardStep(guard);
          if (!nextStep) return;
          const distance = Math.hypot(nextStep.x - guard.x, nextStep.y - guard.y);
          if (distance > 0.08) {
            guard.x += ((nextStep.x - guard.x) / distance) * guard.speed * delta;
            guard.y += ((nextStep.y - guard.y) / distance) * guard.speed * delta;
          }
          return;
        }

        const target = guard.route[guard.target];
        const distance = Math.hypot(target.x - guard.x, target.y - guard.y);
        if (distance < 0.1) guard.target = (guard.target + 1) % guard.route.length;
        else {
          guard.x += ((target.x - guard.x) / distance) * guard.speed * delta;
          guard.y += ((target.y - guard.y) / distance) * guard.speed * delta;
        }
      });

      const seen = !player.hidden && player.invisibleUntil < now()
        && guards.some(guard => {
          const blackout = getBlackout(frameTime);
          const inBlackout = player.x * tile >= blackout.x
            && player.x * tile <= blackout.x + blackout.width
            && player.y * tile >= blackout.y
            && player.y * tile <= blackout.y + blackout.height;
          const detectionRange = inBlackout ? 2.45 : 1.85;
          return guard.stunnedUntil < now() && Math.hypot(player.x - guard.x, player.y - guard.y) < detectionRange;
        });
      alert = Math.max(0, Math.min(100, alert + (seen ? 27 : -13) * delta));
      if (cameraRef.current === 'off') powerLevel = Math.min(100, powerLevel + 5 * delta);
      else powerLevel = Math.max(0, powerLevel - 12 * delta);
      if (Math.floor(frameTime * 5) !== lastHudUpdate) {
        lastHudUpdate = Math.floor(frameTime * 5);
        setAlertLevel(Math.round(alert));
        setPower(Math.round(powerLevel));
      }
      if (powerLevel === 0 && cameraRef.current !== 'off') {
        cameraRef.current = 'off';
        setCamera('off');
        setMessage('The monitor ran out of power. Keep moving and find the front door.');
      }
      if (alert >= 100) {
        running = false;
        setHidden(false);
        setStatus('caught');
        setMessage('The Ashborns caught your footsteps. Pick a class and try another route.');
        return;
      }
      if (player.x > 18.3 && player.y > 4.25 && player.y < 6.2) {
        running = false;
        setHidden(false);
        setStatus('escaped');
        setMessage(`You escaped the mansion as a ${classes[pickedClass].name.toLowerCase()}!`);
        return;
      }
      animationFrame = requestAnimationFrame(drawFrame);
    }

    function onKeyDown(event) {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      keys.add(key);
    }
    function onKeyUp(event) { keys.delete(event.key.toLowerCase()); }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    lastTime = now();
    animationFrame = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [pickedClass, status]);

  function startGame() {
    setAlertLevel(0);
    setHidden(false);
    setNearbyHideout(false);
    setCamera('off');
    cameraRef.current = 'off';
    setPower(100);
    setMessage('Find the front door. Stay out of the family’s way.');
    setStatus('playing');
  }

  function pressControl(key) {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }

  function releaseControl(key) {
    window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
  }

  const playing = status === 'playing';
  const currentClass = classes[pickedClass];

  return (
    <div className="games-section ashborn-game" role="region" aria-label="Five Nights at Ashborn's">
      <header className="ashborn-heading">
        <div>
          <span className="ashborn-kicker">A pixel-art mansion escape</span>
          <h3>Five Nights at Ashborn's</h3>
          <p>One old mansion. One very watchful dragonborn family. Find the front door.</p>
        </div>
        <span className={`ashborn-status ${playing ? 'live' : ''}`}>{playing ? 'IN THE HOUSE' : status === 'escaped' ? 'ESCAPED' : status === 'caught' ? 'CAUGHT' : 'READY'}</span>
      </header>

      <div className="ashborn-layout">
        <div className="ashborn-stage-wrap">
          <canvas ref={canvasRef} className="ashborn-stage" width="640" height="352" aria-label="Pixel art map of the Ashborn mansion" />
          <div className="ashborn-stage-footer"><span>THE ASHBORN MANOR</span><span>FOYER <b>→</b> FRONT DOOR</span></div>
        </div>

        <aside className="ashborn-controls">
          {!playing ? (
            <>
              <span className="ashborn-label">Choose your adventurer</span>
              <div className="ashborn-classes" role="group" aria-label="Choose a Dungeons and Dragons class">
                {Object.entries(classes).map(([id, character]) => (
                  <button
                    className={`ashborn-class${pickedClass === id ? ' selected' : ''}`}
                    type="button"
                    key={id}
                    aria-pressed={pickedClass === id}
                    onClick={() => setPickedClass(id)}
                  >
                    <span className="ashborn-class-mark" style={{ '--class-color': character.color }}>{character.name[0]}</span>
                    <span><strong>{character.name}</strong><small>{character.role}</small></span>
                  </button>
                ))}
              </div>
              <p className="ashborn-ability"><b>{currentClass.ability}</b><span>SPACE</span></p>
              <button className="ashborn-start" type="button" onClick={startGame}>{status === 'ready' ? 'ENTER THE MANOR' : 'TRY AGAIN'}</button>
            </>
          ) : (
            <>
              <div className="ashborn-monitor">
                <div className="ashborn-monitor-heading"><span>SECURITY FEED</span><b>POWER {power}%</b></div>
                <div className="ashborn-power"><span style={{ width: `${power}%` }} /></div>
                <div className="ashborn-cams" aria-label="Security cameras">
                  {[
                    ['west', 'CAM 01', 'West'],
                    ['foyer', 'CAM 02', 'Foyer'],
                    ['east', 'CAM 03', 'East']
                  ].map(([id, number, name]) => (
                    <button
                      className={camera === id ? 'selected' : ''}
                      type="button"
                      key={id}
                      aria-pressed={camera === id}
                      disabled={power <= 0}
                      onClick={() => {
                        const nextCamera = camera === id ? 'off' : id;
                        cameraRef.current = nextCamera;
                        setCamera(nextCamera);
                        setMessage(nextCamera === 'off' ? 'Monitor offline. Your power is recovering.' : `${number} ${name} feed live. Keep moving while you watch.`);
                      }}
                    ><b>{number}</b><span>{name}</span></button>
                  ))}
                </div>
              </div>
              <span className="ashborn-label">Suspicion</span>
              <div className="ashborn-alert" role="meter" aria-label="Family suspicion" aria-valuemin="0" aria-valuemax="100" aria-valuenow={alertLevel}>
                <span style={{ width: `${alertLevel}%` }} />
              </div>
              <div className="ashborn-readout"><b>{alertLevel}%</b><span>{hidden ? 'OUT OF SIGHT' : alertLevel > 55 ? 'THEY HEARD YOU' : 'QUIET FOR NOW'}</span></div>
              <p className="ashborn-message" aria-live="polite">{message}</p>
              <div className="ashborn-keyguide"><span><b>WASD</b> MOVE</span><span><b>E</b> HIDE</span><span><b>SPACE</b> {currentClass.ability.toUpperCase()}</span></div>
              <div className="ashborn-mobile-controls" aria-label="Touch controls">
                <div className="ashborn-dpad">
                  <button type="button" aria-label="Move up" onPointerDown={() => pressControl('ArrowUp')} onPointerUp={() => releaseControl('ArrowUp')} onPointerLeave={() => releaseControl('ArrowUp')}>↑</button>
                  <button type="button" aria-label="Move left" onPointerDown={() => pressControl('ArrowLeft')} onPointerUp={() => releaseControl('ArrowLeft')} onPointerLeave={() => releaseControl('ArrowLeft')}>←</button>
                  <button type="button" aria-label="Move down" onPointerDown={() => pressControl('ArrowDown')} onPointerUp={() => releaseControl('ArrowDown')} onPointerLeave={() => releaseControl('ArrowDown')}>↓</button>
                  <button type="button" aria-label="Move right" onPointerDown={() => pressControl('ArrowRight')} onPointerUp={() => releaseControl('ArrowRight')} onPointerLeave={() => releaseControl('ArrowRight')}>→</button>
                </div>
                <button className="ashborn-action" type="button" onPointerDown={() => pressControl(' ')} onPointerUp={() => releaseControl(' ')} onPointerLeave={() => releaseControl(' ')}>{currentClass.ability}</button>
                {nearbyHideout ? <button className="ashborn-action hide-action" type="button" onPointerDown={() => pressControl('e')} onPointerUp={() => releaseControl('e')} onPointerLeave={() => releaseControl('e')}>{hidden ? 'Leave hiding place' : 'Hide'}</button> : null}
              </div>
            </>
          )}
          <p className="ashborn-message" aria-live="polite">{playing ? '' : message}</p>
        </aside>
      </div>
      <p className="ashborn-hint">{playing ? 'Use the gaps between rooms. The front door is on the far right.' : 'The family patrols the halls. Hide behind the trunks, then make your move.'}</p>
    </div>
  );
};