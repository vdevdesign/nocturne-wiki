window.FiveNightsAtAshborns = function FiveNightsAtAshborns() {
  const classes = {
    fighter: { name: 'Fighter', role: 'Hold the line', ability: 'Shield bash', color: '#d8b15e' },
    rogue: { name: 'Rogue', role: 'Move unseen', ability: 'Shadowstep', color: '#77b7a2' },
    wizard: { name: 'Wizard', role: 'Bend the light', ability: 'Glamour', color: '#8fa9dc' }
  };
  const canvasRef = React.useRef(null);
  const hasKeyRef = React.useRef(false);
  const rewardClaimedRef = React.useRef(false);
  const [pickedClass, setPickedClass] = React.useState('rogue');
  const [status, setStatus] = React.useState('ready');
  const [alertLevel, setAlertLevel] = React.useState(0);
  const [hidden, setHidden] = React.useState(false);
  const [nearbyHideout, setNearbyHideout] = React.useState(false);
  const [nearbyChest, setNearbyChest] = React.useState(null);
  const [nearbyDoor, setNearbyDoor] = React.useState(null);
  const [doorLabel, setDoorLabel] = React.useState('');
  const [doorClosed, setDoorClosed] = React.useState(false);
  const [doorSeconds, setDoorSeconds] = React.useState(0);
  const [flashlightCharge, setFlashlightCharge] = React.useState(100);
  const [flashlightLit, setFlashlightLit] = React.useState(false);
  const [visualThreat, setVisualThreat] = React.useState(false);
  const [hasKey, setHasKey] = React.useState(false);
  const [goldReward, setGoldReward] = React.useState(null);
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
    // Four rooms joined by a central cross hall. Every room touches the hall
    // through two or more doorways, so no room is a dead end.
    const map = [
      '######################',
      '#.........#..........#',
      '#.........#..........#',
      '#.........#..........#',
      '#.........#..........#',
      '####..####.#####..####',
      '#....................#',
      '#....................#',
      '####..####.#####..####',
      '#.........#..........#',
      '#.........#..........#',
      '#.........#..........#',
      '#.........#..........#',
      '######################'
    ];

    const hideouts = [{ x: 2.5, y: 1.5 }, { x: 15.5, y: 1.5 }, { x: 8.5, y: 12.5 }, { x: 18.5, y: 11.5 }];
    const chests = [{ x: 8.5, y: 1.5 }, { x: 13.5, y: 2.5 }, { x: 2.5, y: 11.5 }, { x: 17.5, y: 10.5 }];
    const doorLabels = {
      '4,5': 'WEST LIBRARY', '5,5': 'WEST LIBRARY',
      '10,5': 'NORTH FOYER',
      '16,5': 'EAST STUDY', '17,5': 'EAST STUDY',
      '4,8': 'WEST GALLERY', '5,8': 'WEST GALLERY',

      '16,8': 'SOUTH WING', '17,8': 'SOUTH WING'
    };
    // Doorways are double-width passages so the player never gets wedged.
    const doorways = [[4, 5], [5, 5], [10, 5], [16, 5], [17, 5], [4, 8], [5, 8], [16, 8], [17, 8]];
    const doors = doorways.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, label: doorLabels[`${x},${y}`], closedUntil: 0 }));
    // Front door: the single exit on the east side of the cross hall.
    const exitX = 21;
    const exitTop = 6.15;
    const exitBottom = 7.85;
    const exitTriggerX = 20.55;
    const hideoutRadius = 0.62;
    const chestRadius = 0.62;
    const keyChest = Math.floor(Math.random() * chests.length);
    const openedChests = new Set();
    const player = { x: 1.5, y: 6.5, facingX: 1, facingY: 0, hidden: false, invisibleUntil: 0, stunnedUntil: 0 };
    const guards = [
      { x: 4.5, y: 1.5, route: [{ x: 4.5, y: 1.5 }, { x: 4.5, y: 12.5 }], target: 1, speed: 1.0, mode: 'patrol', pauseUntil: 0, stunnedUntil: 0, tint: '#d48c67' },
      { x: 16.5, y: 12.5, route: [{ x: 16.5, y: 12.5 }, { x: 16.5, y: 1.5 }], target: 1, speed: 1.1, mode: 'patrol', pauseUntil: 0, stunnedUntil: 0, tint: '#b67c62' }
    ];
    // Guards glide between waypoints along the graph of open tiles, so their
    // patrol routes always follow hallways and doorways.
    function findPath(start, goal, timeForDoors) {
      const queue = [start];
      const cameFrom = new Map([[`${start.x},${start.y}`, null]]);
      const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let index = 0; index < queue.length; index += 1) {
        const current = queue[index];
        if (current.x === goal.x && current.y === goal.y) {
          const path = [];
          let cursor = current;
          while (cursor) {
            path.unshift(cursor);
            cursor = cameFrom.get(`${cursor.x},${cursor.y}`);
          }
          return path;
        }
        for (const [stepX, stepY] of directions) {
          const next = { x: current.x + stepX, y: current.y + stepY };
          const key = `${next.x},${next.y}`;
          if (cameFrom.has(key) || map[next.y]?.[next.x] !== '.') continue;
          if (timeForDoors && isClosedDoorAt(next.x, next.y, timeForDoors)) continue;
          cameFrom.set(key, current);
          queue.push(next);
        }
      }
      return null;
    }
    const keys = new Set();
    const cameraFeeds = {
      west: { label: 'WEST HALL', x: 32, y: 96, width: 256, height: 160 },
      foyer: { label: 'FOYER', x: 288, y: 192, width: 128, height: 64 },
      east: { label: 'EAST HALL', x: 384, y: 96, width: 288, height: 160 }
    };
    const blackoutWings = {
      west: { label: 'WEST WING', x: 0, y: 0, width: 160, height: 192 },
      southEast: { label: 'SOUTH WING', x: 544, y: 224, width: 160, height: 224 }
    };
    function getBlackout(time) {
      const id = Math.floor(time / 7) % 2 === 0 ? 'west' : 'southEast';
      return blackoutWings[id];
    }
    function isClosedDoorAt(x, y, time) {
      return doors.some(door => door.closedUntil > time
        && Math.floor(door.x) === x && Math.floor(door.y) === y);
    }
    function guardInFlashlight(guard) {
      const offsetX = guard.x - player.x;
      const offsetY = guard.y - player.y;
      const distance = Math.hypot(offsetX, offsetY);
      return distance <= 5.2 && distance > 0
        && (offsetX * player.facingX + offsetY * player.facingY) / distance > 0.45;
    }
    // Collision: walls are solid bounding boxes, closed doors seal their tile,
    // and hideouts/chests block a small box around their footprint. The player
    // is a small circle checked against those boxes so corners slide cleanly.
    const bodyRadius = 0.24;
    function solidBoxes(time) {
      const boxes = [];
      doors.forEach(door => {
        if (door.closedUntil > time) {
          const tx = Math.floor(door.x);
          const ty = Math.floor(door.y);
          boxes.push({ x0: tx + 0.08, y0: ty + 0.08, x1: tx + 0.92, y1: ty + 0.92 });
        }
      });
      hideouts.forEach((spot, index) => boxes.push({ item: `hideout:${index}`, x0: spot.x - hideoutRadius, y0: spot.y - hideoutRadius, x1: spot.x + hideoutRadius, y1: spot.y + hideoutRadius }));
      chests.forEach((chest, index) => boxes.push({ item: `chest:${index}`, x0: chest.x - chestRadius, y0: chest.y - chestRadius, x1: chest.x + chestRadius, y1: chest.y + chestRadius }));
      return boxes;
    }
    function insideExitGap(x, y) {
      return Math.abs(x - exitX) < 0.2 && y > exitTop && y < exitBottom;
    }
    function circleHitsBox(x, y, box, radius) {
      const closestX = Math.max(box.x0, Math.min(x, box.x1));
      const closestY = Math.max(box.y0, Math.min(y, box.y1));
      return Math.hypot(x - closestX, y - closestY) < radius;
    }
    function positionBlocked(x, y, radius, time, ignoreBoxes) {
      const minX = Math.floor(x - radius);
      const maxX = Math.floor(x + radius);
      const minY = Math.floor(y - radius);
      const maxY = Math.floor(y + radius);
      for (let ty = minY; ty <= maxY; ty += 1) {
        for (let tx = minX; tx <= maxX; tx += 1) {
          const cell = map[ty]?.[tx];
          if (cell !== '.') {
            if (circleHitsBox(x, y, { x0: tx, y0: ty, x1: tx + 1, y1: ty + 1 }, radius)) return true;
          } else if (isClosedDoorAt(tx, ty, time)) {
            if (circleHitsBox(x, y, { x0: tx + 0.08, y0: ty + 0.08, x1: tx + 0.92, y1: ty + 0.92 }, radius)) return true;
          }
        }
      }
      return solidBoxes(time).some(box => !(ignoreBoxes && ignoreBoxes.includes(box.item)) && circleHitsBox(x, y, box, radius));
    }
    function guardPace(guard, delta, time) {
      if (!guard.path || guard.pathIndex >= guard.path.length) {
        const from = { x: Math.floor(guard.x), y: Math.floor(guard.y) };
        const to = { x: Math.floor(guard.route[guard.target].x), y: Math.floor(guard.route[guard.target].y) };
        const path = findPath(from, to, time);
        if (!path || path.length < 2) {
          guard.target = (guard.target + 1) % guard.route.length;
          guard.path = null;
          return;
        }
        guard.path = path.slice(1).map(cell => ({ x: cell.x + 0.5, y: cell.y + 0.5 }));
        guard.pathIndex = 0;
      }
      const waypoint = guard.path[guard.pathIndex];
      const dx = waypoint.x - guard.x;
      const dy = waypoint.y - guard.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 0.06) {
        guard.pathIndex += 1;
        if (guard.pathIndex >= guard.path.length) {
          guard.path = null;
          guard.target = (guard.target + 1) % guard.route.length;
        }
        return;
      }
      const step = Math.min(distance, guard.speed * delta);
      guard.x += (dx / distance) * step;
      guard.y += (dy / distance) * step;
    }
    function guardChase(guard, delta, time) {
      const goal = { x: Math.floor(player.x), y: Math.floor(player.y) };
      const start = { x: Math.floor(guard.x), y: Math.floor(guard.y) };
      if (start.x === goal.x && start.y === goal.y) {
        const dx = player.x - guard.x;
        const dy = player.y - guard.y;
        const distance = Math.hypot(dx, dy);
        if (distance > 0.02) {
          const step = Math.min(distance, guard.speed * delta);
          guard.x += (dx / distance) * step;
          guard.y += (dy / distance) * step;
        }
        return;
      }
      if (!guard.chasePath || guard.chaseGoalX !== goal.x || guard.chaseGoalY !== goal.y || guard.chaseAt < time - 0.35) {
        guard.chaseAt = time;
        guard.chaseGoalX = goal.x;
        guard.chaseGoalY = goal.y;
        const path = findPath(start, goal, time);
        guard.chasePath = path && path.length > 1 ? path.slice(1) : null;
        if (guard.chasePath) guard.chasePath[guard.chasePath.length - 1] = { x: player.x, y: player.y };
      }
      if (!guard.chasePath || !guard.chasePath.length) return;
      const waypoint = guard.chasePath[0];
      const dx = waypoint.x - guard.x;
      const dy = waypoint.y - guard.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 0.08) {
        guard.chasePath.shift();
        return;
      }
      const step = Math.min(distance, guard.speed * delta);
      guard.x += (dx / distance) * step;
      guard.y += (dy / distance) * step;
    }
    const now = () => performance.now() / 1000;
    let alert = 0;
    let powerLevel = 100;
    let flashlightLevel = 100;
    let lastTime = now();
    let lastHudUpdate = 0;
    let animationFrame = 0;
    let pendingInteract = false;
    let pendingAbility = false;
    let abilityReadyAt = 0;
    let graceUntil = now() + 2.6;
    let hasKeyLocal = hasKeyRef.current;
    let doorMessageShown = false;
    let lastNearbyHideout = false;
    let lastNearbyChest = null;
    let lastNearbyDoor = null;
    let lastDoorClosed = false;
    let lastDoorSeconds = 0;
    let lastVisualThreat = false;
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

    function drawScene(time, flashlightOn) {
      context.fillStyle = '#0c0d12';
      context.fillRect(0, 0, canvas.width, canvas.height);
      for (let row = 0; row < map.length; row += 1) {
        for (let column = 0; column < map[row].length; column += 1) {
          const x = column * tile;
          const y = row * tile;
          const isExitGap = column === exitX && row >= 6 && row <= 7;
          if (map[row][column] === '#' || isExitGap) {
            // Walls: dark slate bricks with a lit cap and deep mortar lines.
            context.fillStyle = '#2a2d38';
            context.fillRect(x, y, tile, tile);
            context.fillStyle = '#3a3e4c';
            context.fillRect(x + 1, y + 1, 15, 14);
            context.fillRect(x + 17, y + 1, 14, 14);
            context.fillRect(x + 1, y + 17, 22, 14);
            context.fillStyle = '#52576a';
            context.fillRect(x, y, tile, 3);
            if (map[row + 1]?.[column] === '.') {
              context.fillStyle = '#0a0b10';
              context.fillRect(x, y + tile - 3, tile, 3);
            }
          } else {
            // Floor: warm checkered boards, each tile clearly outlined.
            context.fillStyle = (row + column) % 2 ? '#8a7f6d' : '#9a8e78';
            context.fillRect(x, y, tile, tile);
            context.strokeStyle = 'rgba(40, 30, 24, 0.5)';
            context.lineWidth = 1;
            context.strokeRect(x + 0.5, y + 0.5, tile - 1, tile - 1);
            context.fillStyle = 'rgba(40, 30, 24, 0.16)';
            context.fillRect(x + 14, y + 3, 1, tile - 6);
            context.fillRect(x + 4, y + 18, 10, 1);
            context.fillRect(x + 20, y + 9, 8, 1);
          }
        }
      }

      // A red runner traces the main cross hall toward the front door.
      for (let row = 0; row < map.length; row += 1) {
        for (let column = 0; column < map[row].length; column += 1) {
          if (map[row][column] !== '.') continue;
          if (row === 6 || row === 7) {
            context.fillStyle = 'rgba(122, 52, 56, 0.72)';
            context.fillRect(column * tile + 4, row * tile + 6, tile - 8, tile - 12);
            context.fillStyle = 'rgba(201, 150, 108, 0.5)';
            context.fillRect(column * tile + 4, row * tile + 6, tile - 8, 2);
          }
        }
      }

      hideouts.forEach((spot, index) => {
        const x = spot.x * tile - 15;
        const y = spot.y * tile - 14;
        // A warm lantern glow marks each hiding wardrobe as cover.
        context.fillStyle = `rgba(140, 200, 150, ${0.12 + Math.sin(time * 2.5 + index) * 0.05})`;
        context.beginPath();
        context.arc(spot.x * tile, spot.y * tile, 22, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#1e1614';
        context.fillRect(x - 1, y, 32, 29);
        context.fillStyle = '#7a4f33';
        context.fillRect(x + 1, y + 4, 28, 24);
        context.fillStyle = '#a06c44';
        context.fillRect(x + 3, y + 5, 24, 4);
        context.fillStyle = '#33231e';
        context.fillRect(x + 14, y + 6, 2, 20);
        context.fillStyle = '#9bd3a3';
        context.fillRect(x + 7, y + 3, 2, 2);
        context.fillRect(x + 21, y + 3, 2, 2);
        context.fillStyle = '#e3c677';
        context.font = 'bold 8px monospace';
        context.fillText('HIDE', x + 6, y + 39);
      });

      context.font = 'bold 9px monospace';
      context.fillStyle = 'rgba(240, 224, 186, 0.8)';
      [['WEST LIBRARY', 40, 48], ['EAST STUDY', 356, 48], ['WEST GALLERY', 40, 404], ['SOUTH WING', 356, 404]]
        .forEach(([label, x, y]) => context.fillText(label, x, y));

      chests.forEach((chest, index) => {
        const x = chest.x * tile - 14;
        const y = chest.y * tile - 12;
        const opened = openedChests.has(index);
        // A gold shimmer says "this is a chest you can search".
        if (!opened) {
          context.fillStyle = `rgba(240, 204, 110, ${0.14 + Math.sin(time * 4 + index) * 0.06})`;
          context.beginPath();
          context.arc(chest.x * tile, chest.y * tile, 21, 0, Math.PI * 2);
          context.fill();
        }
        context.fillStyle = '#1f1613';
        context.fillRect(x - 1, y + 6, 30, 21);
        context.fillStyle = '#9a5f33';
        context.fillRect(x + 1, y + 8, 26, 16);
        context.fillStyle = '#d09a56';
        context.fillRect(x + 1, opened ? y + 1 : y + 4, 26, 6);
        context.fillStyle = '#3a2418';
        context.fillRect(x + 1, y + 12, 26, 2);
        context.fillStyle = '#ffe08a';
        context.fillRect(x + 11, y + 10, 6, 6);
        context.fillStyle = '#6b3f1f';
        context.fillRect(x + 13, y + 12, 2, 2);
        if (opened) {
          context.fillStyle = '#231e1d';
          context.fillRect(x + 4, y + 14, 20, 8);
          if (index === keyChest && !hasKeyLocal) {
            context.fillStyle = '#f2cf65';
            context.fillRect(x + 9, y + 17, 10, 2);
            context.fillRect(x + 16, y + 15, 2, 6);
            context.fillRect(x + 12, y + 19, 2, 2);
          }
        }
        context.fillStyle = opened ? '#8e8272' : '#ffe08a';
        context.font = 'bold 8px monospace';
        context.fillText(opened ? 'OPEN' : 'CHEST', x + 1, y + 39);
      });

      doors.forEach(door => {
        const x = door.x * tile;
        const y = door.y * tile;
        const isClosed = door.closedUntil > time;
        // Door frames sit on the wall line; an open doorway shows a green light.
        context.fillStyle = '#1c1714';
        context.fillRect(x - 15, y - 3, 30, 6);
        context.fillStyle = '#8a6a3e';
        context.fillRect(x - 15, y - 3, 4, 6);
        context.fillRect(x + 11, y - 3, 4, 6);
        if (isClosed) {
          context.fillStyle = '#1b120e';
          context.fillRect(x - 11, y - 14, 22, 28);
          context.fillStyle = '#7a4c2e';
          context.fillRect(x - 9, y - 12, 18, 24);
          context.fillStyle = '#b07b4c';
          context.fillRect(x - 6, y - 9, 12, 3);
          context.fillStyle = '#f0c869';
          context.fillRect(x + 4, y - 1, 3, 4);
        } else {
          context.fillStyle = `rgba(129, 200, 130, ${0.55 + Math.sin(time * 4) * 0.2})`;
          context.fillRect(x - 6, y - 2, 12, 4);
        }
      });

      // Front door: the exit gap in the east wall of the cross hall.
      const doorX = exitX * tile;
      const doorY = 7 * tile;
      context.fillStyle = '#0b140d';
      context.fillRect(doorX, exitTop * tile, tile, (exitBottom - exitTop) * tile);
      context.fillStyle = hasKeyLocal ? '#7fc27f' : '#7a4c2e';
      context.fillRect(doorX + 6, exitTop * tile + 2, tile - 10, (exitBottom - exitTop) * tile - 4);
      context.fillStyle = hasKeyLocal ? '#c1f0b4' : '#b07b4c';
      context.fillRect(doorX + 9, exitTop * tile + 5, 4, (exitBottom - exitTop) * tile - 10);
      context.fillStyle = hasKeyLocal ? '#1d3a22' : '#f0c869';
      context.fillRect(doorX + 16, doorY - 2, 4, 5);
      context.fillStyle = `rgba(140, 220, 140, ${0.1 + Math.sin(time * 3) * 0.05})`;
      context.fillRect(doorX - 20, exitTop * tile, 52, (exitBottom - exitTop) * tile);
      context.fillStyle = hasKeyLocal ? '#b9e8a6' : '#ffcf78';
      context.font = 'bold 8px monospace';
      context.save();
      context.translate(doorX - 4, doorY - 4);
      context.rotate(-Math.PI / 2);
      context.fillText(hasKeyLocal ? 'EXIT OPEN' : 'EXIT LOCKED', 0, 0);
      context.restore();
      // A small family portrait hangs on the north hall wall.
      context.fillStyle = '#342d31';
      context.fillRect(646, 36, 30, 44);
      context.fillStyle = '#bf9a61';
      context.fillRect(650, 40, 22, 36);
      context.fillStyle = '#5c4c48';
      context.fillRect(653, 43, 16, 30);
      context.fillStyle = '#dbbd81';
      context.fillRect(657, 47, 8, 8);
      context.fillStyle = hasKeyLocal ? '#b9e8a6' : '#ffcf78';
      context.font = 'bold 8px monospace';
      context.textAlign = 'center';
      context.fillText(hasKeyLocal ? 'EXIT OPEN' : 'EXIT', doorX + 16, exitBottom * tile + 12);
      context.textAlign = 'left';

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
      context.fillText(`LIGHTS OUT: ${blackout.label}`, 12, canvas.height - 12);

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
        context.fillRect(canvas.width - 23, 10, 7, 7);
      }

      if (flashlightOn) {
        const centerX = player.x * tile;
        const centerY = player.y * tile;
        const angle = Math.atan2(player.facingY, player.facingX);
        context.save();
        context.globalCompositeOperation = 'lighter';
        context.fillStyle = 'rgba(255, 227, 151, 0.32)';
        context.beginPath();
        context.moveTo(centerX, centerY);
        context.arc(centerX, centerY, 5.2 * tile, angle - 0.48, angle + 0.48);
        context.closePath();
        context.fill();
        context.restore();
        guards.forEach(guard => {
          if (!guardInFlashlight(guard)) return;
          const gx = guard.x * tile - 16;
          const gy = guard.y * tile - 16;
          context.strokeStyle = '#ffe397';
          context.lineWidth = 2;
          context.strokeRect(gx - 3, gy - 3, 38, 38);
          context.fillStyle = '#fff0b0';
          context.fillRect(gx + 7, gy + 12, 5, 4);
          context.fillRect(gx + 20, gy + 12, 5, 4);
          context.font = 'bold 9px monospace';
          context.fillText('SIGHTED', gx - 3, gy - 7);
        });
      }
    }

    function drawFrame(time) {
      const frameTime = time / 1000;
      const flashlightOn = keys.has('f') && flashlightLevel > 0;
      drawScene(frameTime, flashlightOn);
      if (!running) return;

      const delta = Math.min(0.05, Math.max(0, frameTime - lastTime));
      lastTime = frameTime;
      const speed = keys.has('shift') ? 2.7 : 2.15;
      let moveX = 0;
      let moveY = 0;
      if (keys.has('arrowleft') || keys.has('a')) moveX -= 1;
      if (keys.has('arrowright') || keys.has('d')) moveX += 1;
      if (keys.has('arrowup') || keys.has('w')) moveY -= 1;
      if (keys.has('arrowdown') || keys.has('s')) moveY += 1;
      if (moveX || moveY) {
        if (Math.abs(moveX) >= Math.abs(moveY)) {
          player.facingX = Math.sign(moveX);
          player.facingY = 0;
        } else {
          player.facingX = 0;
          player.facingY = Math.sign(moveY);
        }
        const magnitude = Math.hypot(moveX, moveY);
        const stepX = (moveX / magnitude) * speed * delta;
        const stepY = (moveY / magnitude) * speed * delta;
        if (!insideExitGap(player.x, player.y)) {
          if (player.hidden) {
            player.hidden = false;
            setHidden(false);
          }
          // Move on each axis only if the new position clears every wall box.
          if (!positionBlocked(player.x + stepX, player.y, bodyRadius, frameTime)) player.x += stepX;
          if (!positionBlocked(player.x, player.y + stepY, bodyRadius, frameTime)) player.y += stepY;
        }
      }

      const nearSpot = hideouts.some(spot => Math.hypot(player.x - spot.x, player.y - spot.y) < 1.2);
      if (nearSpot !== lastNearbyHideout) {
        lastNearbyHideout = nearSpot;
        setNearbyHideout(nearSpot);
      }
      const chestIndex = chests.findIndex(chest => Math.hypot(player.x - chest.x, player.y - chest.y) < 1.2);
      const nextNearbyChest = chestIndex < 0 ? null : chestIndex;
      if (nextNearbyChest !== lastNearbyChest) {
        lastNearbyChest = nextNearbyChest;
        setNearbyChest(nextNearbyChest);
      }
      const doorIndex = doors.findIndex(door => Math.hypot(player.x - door.x, player.y - door.y) < 1.1);
      const nextNearbyDoor = doorIndex < 0 ? null : doorIndex;
      if (nextNearbyDoor !== lastNearbyDoor) {
        lastNearbyDoor = nextNearbyDoor;
        setNearbyDoor(nextNearbyDoor);
        setDoorLabel(doorIndex < 0 ? '' : doors[doorIndex].label);
      }
      const activeDoor = doorIndex < 0 ? null : doors[doorIndex];
      const isDoorClosed = Boolean(activeDoor && activeDoor.closedUntil > now());
      const secondsRemaining = isDoorClosed ? Math.ceil(activeDoor.closedUntil - now()) : 0;
      if (isDoorClosed !== lastDoorClosed) {
        lastDoorClosed = isDoorClosed;
        setDoorClosed(isDoorClosed);
      }
      if (secondsRemaining !== lastDoorSeconds) {
        lastDoorSeconds = secondsRemaining;
        setDoorSeconds(secondsRemaining);
      }
      if (pendingInteract) {
        pendingInteract = false;
        if (player.hidden) {
          player.hidden = false;
          setHidden(false);
        } else if (chestIndex >= 0) {
          if (openedChests.has(chestIndex)) {
            setMessage(chestIndex === keyChest ? 'The chest is open. You already took the key.' : 'This chest is empty. Search another room.');
          } else {
            openedChests.add(chestIndex);
            if (chestIndex === keyChest) {
              hasKeyLocal = true;
              hasKeyRef.current = true;
              setHasKey(true);
              setMessage('You found the brass key. The front door is unlocked.');
            } else {
              setMessage('Empty chest. The key is hidden in another room.');
            }
          }
        } else if (doorIndex >= 0) {
          const door = doors[doorIndex];
          if (door.closedUntil > now()) {
            door.closedUntil = 0;
            setMessage(`${door.label} opened. Check the hall before you move.`);
          } else {
            door.closedUntil = now() + 4;
            setMessage(`${door.label} shut for four seconds. Watch the visual threat cue.`);
          }
        } else if (nearSpot) {
          player.hidden = true;
          setHidden(true);
          setMessage('They stop to search for four seconds. Leave cover before the footsteps start again.');
        }
      }
      // Abilities are edge-triggered on keydown (queued in onKeyDown) so a
      // quick tap is never missed, and a short cooldown stops re-triggering.
      if (pendingAbility) {
        pendingAbility = false;
        const timeNow = now();
        if (timeNow >= abilityReadyAt) {
          abilityReadyAt = timeNow + 1.6;
          if (pickedClass === 'fighter') {
            const target = guards.find(guard => Math.hypot(player.x - guard.x, player.y - guard.y) < 1.8);
            if (target) {
              target.stunnedUntil = timeNow + 2.5;
              setMessage('Shield bash! You have a moment to move.');
            } else setMessage('No one is close enough to bash.');
          } else if (pickedClass === 'rogue') {
            // Shadowstep: blink up to 3 tiles in the facing direction, stopping
            // at the last unblocked spot. Never lands inside a wall or off-map.
            let landed = { x: player.x, y: player.y };
            const dirX = player.facingX;
            const dirY = player.facingY;
            for (let step = 0.25; step <= 3.2 + 0.001; step += 0.25) {
              const candX = player.x + dirX * step;
              const candY = player.y + dirY * step;
              if (positionBlocked(candX, candY, bodyRadius, frameTime)) break;
              landed = { x: candX, y: candY };
            }
            player.x = landed.x;
            player.y = landed.y;
            if (player.hidden) setHidden(false);
            player.hidden = false;
            alert = Math.max(0, alert - 22);
            setMessage('Shadowstep! You vanish across the floorboards.');
          } else {
            player.invisibleUntil = timeNow + 2.8;
            setMessage('Glamour holds for a few seconds. Keep moving.');
          }
        }
      }

      const currentTime = now();
      if (flashlightOn) {
        guards.forEach(guard => {
          if (guardInFlashlight(guard)) guard.stunnedUntil = Math.max(guard.stunnedUntil, currentTime + 0.12);
        });
      }
      const sightRadius = 2.6;
      guards.forEach(guard => {
        if (guard.stunnedUntil > currentTime) return;
        if (player.hidden) {
          if (guard.mode === 'seek') {
            guard.mode = 'search';
            guard.pauseUntil = currentTime + 4;
          }
          if (guard.mode === 'search' && currentTime < guard.pauseUntil) return;
          if (guard.mode === 'search') guard.mode = 'patrol';
        } else if (Math.hypot(player.x - guard.x, player.y - guard.y) < sightRadius) {
          // Close enough to give chase: path toward the player's tile.
          guard.mode = 'seek';
          guardChase(guard, delta, currentTime);
          return;
        } else {
          // Otherwise resume the patrol route (snapping back onto the path graph).
          if (guard.mode !== 'patrol') {
            guard.mode = 'patrol';
            guard.path = null;
          }
          guardPace(guard, delta, currentTime);
          return;
        }
        if (guard.mode === 'patrol') guardPace(guard, delta, currentTime);
      });

      const seen = currentTime > graceUntil && !player.hidden && player.invisibleUntil < currentTime
        && guards.some(guard => {
          return guard.stunnedUntil < currentTime && Math.hypot(player.x - guard.x, player.y - guard.y) < sightRadius;
        });
      const threatVisible = !player.hidden && guards.some(guard => Math.hypot(player.x - guard.x, player.y - guard.y) < 5.2);
      if (threatVisible !== lastVisualThreat) {
        lastVisualThreat = threatVisible;
        setVisualThreat(threatVisible);
      }
      // Suspicion rises slowly while a guard has you in sight and cools off
      // quickly once you break line of sight. It takes roughly five seconds of
      // continuous exposure to go from calm to caught, so one glimpse is not fatal.
      alert = Math.max(0, Math.min(100, alert + (seen ? 20 : -16) * delta));
      if (cameraRef.current === 'off') powerLevel = Math.min(100, powerLevel + 5 * delta);
      else powerLevel = Math.max(0, powerLevel - 12 * delta);
      if (flashlightOn) flashlightLevel = Math.max(0, flashlightLevel - 32 * delta);
      else flashlightLevel = Math.min(100, flashlightLevel + 10 * delta);
      if (Math.floor(frameTime * 5) !== lastHudUpdate) {
        lastHudUpdate = Math.floor(frameTime * 5);
        setAlertLevel(Math.round(alert));
        setPower(Math.round(powerLevel));
        setFlashlightCharge(Math.round(flashlightLevel));
        setFlashlightLit(flashlightOn);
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
      if (player.x > exitTriggerX && player.y > exitTop && player.y < exitBottom) {
        if (hasKeyLocal) {
          running = false;
          setHidden(false);
          setStatus('escaped');
          const escapeMessage = `You escaped the mansion as a ${classes[pickedClass].name.toLowerCase()}!`;
          setMessage(`${escapeMessage} Claiming your gold reward...`);
          if (!rewardClaimedRef.current) {
            rewardClaimedRef.current = true;
            if (!window.currentUserId || typeof sb === 'undefined') {
              setMessage(`${escapeMessage} Sign in to claim gold from this run.`);
            } else {
              sb.rpc('claim_ashborn_gold')
                .then(({ data, error }) => {
                  if (error) {
                    setMessage(`${escapeMessage} Gold reward failed: ${error.message}`);
                    return;
                  }
                  const awarded = Number(data?.awarded) || 0;
                  const balance = Number(data?.balance) || 0;
                  setGoldReward(awarded);
                  setMessage(awarded
                    ? `${escapeMessage} You earned ${awarded} gold. Wallet: ${balance}.`
                    : `${escapeMessage} Today's game gold limit has been reached. Wallet: ${balance}.`);
                  window.dispatchEvent(new CustomEvent('nocturne-games-refresh'));
                })
                .catch(error => setMessage(`${escapeMessage} Gold reward failed: ${error.message}`));
            }
          }
          return;
        }
        player.x = exitTriggerX - 0.01;
        if (!doorMessageShown) setMessage('The front door is locked. Find the brass key in one of the chests.');
        doorMessageShown = true;
      } else {
        doorMessageShown = false;
      }
      animationFrame = requestAnimationFrame(drawFrame);
    }

    function onKeyDown(event) {
      if (event.target && /^(input|textarea|select)$/i.test(event.target.tagName)) return;

      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      keys.add(key);
      if (event.repeat) return;
      if (key === ' ') pendingAbility = true;
      if (key === 'e') pendingInteract = true;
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
    setNearbyChest(null);
    setNearbyDoor(null);
    setDoorLabel('');
    setDoorClosed(false);
    setDoorSeconds(0);
    setHasKey(false);
    hasKeyRef.current = false;
    setGoldReward(null);
    rewardClaimedRef.current = false;
    setCamera('off');
    cameraRef.current = 'off';
    setPower(100);
    setFlashlightCharge(100);
    setFlashlightLit(false);
    setVisualThreat(false);
    setMessage('Search the rooms for the key, then make it to the front door.');
    setStatus('playing');
  }

  function controlTarget() {
    return canvasRef.current || window;
  }

  function pressControl(key) {
    controlTarget().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }

  function releaseControl(key) {
    controlTarget().dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
  }



  function useAbility() {
    if (status !== 'playing') return;
    pressControl(' ');
    window.setTimeout(() => releaseControl(' '), 90);
  }

  function pressInteract() {
    if (status !== 'playing') return;
    pressControl('e');
    window.setTimeout(() => releaseControl('e'), 90);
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
        {status === 'escaped' && goldReward > 0 ? <span className="ashborn-gold-reward">+{goldReward} GOLD</span> : null}
      </header>

      <div className="ashborn-layout">
        <div className="ashborn-stage-wrap">
          <canvas ref={canvasRef} className="ashborn-stage" width="704" height="448" aria-label="Pixel art map of the Ashborn mansion" />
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
                <div className="ashborn-flashlight-heading"><span>FLASHLIGHT {flashlightLit ? 'ON' : 'CHARGE'}</span><b>{flashlightCharge}%</b></div>
                <div className="ashborn-flashlight-bar"><span style={{ width: `${flashlightCharge}%` }} /></div>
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
              <p className={`ashborn-visual-cue${visualThreat ? ' threat' : ''}`} role="status">{visualThreat ? 'DRAGONBORN SILHOUETTE NEARBY' : flashlightLit ? 'FLASHLIGHT BEAM ACTIVE' : 'WATCH THE DARK DOORWAYS'}</p>
              {nearbyDoor !== null ? <p className={`ashborn-door-status${doorClosed ? ' closed' : ''}`} role="status">{doorClosed ? `${doorLabel} SEALED · ${doorSeconds}s` : `${doorLabel} · E TO SHUT FOR 4s`}</p> : null}
              <p className="ashborn-key-status">{hasKey ? 'BRASS KEY FOUND' : nearbyChest !== null ? 'PRESS E TO SEARCH THIS CHEST' : 'FIND THE KEY IN ONE OF FOUR CHESTS'}</p>
              <p className="ashborn-message" aria-live="polite">{message}</p>
              <div className="ashborn-keyguide"><span><b>WASD</b> MOVE</span><span><b>F</b> FLASHLIGHT</span><span><b>E</b> DOOR / SEARCH / HIDE</span><span><b>SPACE</b> {currentClass.ability.toUpperCase()}</span></div>
              <div className="ashborn-mobile-controls" aria-label="Touch controls">
                <div className="ashborn-dpad">
                  <button type="button" aria-label="Move up" onPointerDown={() => pressControl('ArrowUp')} onPointerUp={() => releaseControl('ArrowUp')} onPointerLeave={() => releaseControl('ArrowUp')}>↑</button>
                  <button type="button" aria-label="Move left" onPointerDown={() => pressControl('ArrowLeft')} onPointerUp={() => releaseControl('ArrowLeft')} onPointerLeave={() => releaseControl('ArrowLeft')}>←</button>
                  <button type="button" aria-label="Move down" onPointerDown={() => pressControl('ArrowDown')} onPointerUp={() => releaseControl('ArrowDown')} onPointerLeave={() => releaseControl('ArrowDown')}>↓</button>
                  <button type="button" aria-label="Move right" onPointerDown={() => pressControl('ArrowRight')} onPointerUp={() => releaseControl('ArrowRight')} onPointerLeave={() => releaseControl('ArrowRight')}>→</button>
                </div>
                <button className="ashborn-action" type="button" onClick={useAbility}><span>{currentClass.ability.toUpperCase()}</span></button>
                <button className={`ashborn-action${flashlightLit ? ' flashlight-on' : ''}`} type="button" onClick={() => { pressControl('f'); window.setTimeout(() => releaseControl('f'), 90); }}>Flashlight</button>
                {nearbyChest !== null ? <button className="ashborn-action hide-action" type="button" onClick={pressInteract}>Search chest</button> : nearbyDoor !== null ? <button className="ashborn-action hide-action" type="button" onClick={pressInteract}>{doorClosed ? `Open ${doorSeconds}s` : `Shut ${doorLabel}`}</button> : nearbyHideout ? <button className="ashborn-action hide-action" type="button" onClick={pressInteract}>{hidden ? 'Leave hiding place' : 'Hide'}</button> : null}
              </div>
            </>
          )}
          <p className="ashborn-message" aria-live="polite">{playing ? '' : message}</p>
        </aside>
      </div>
      <p className="ashborn-hint">{playing ? 'Flashlight-check dark halls, shut a doorway to buy four seconds, search all wings for the key, then escape.' : 'The key moves between four room chests each run. Watch the dark doorways, then search and escape.'}</p>
    </div>
  );
};