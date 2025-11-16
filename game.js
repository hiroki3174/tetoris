// Canvas setup
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('nextCanvas');
const nextCtx = nextCanvas.getContext('2d');
const particleCanvas = document.getElementById('particleCanvas');
const particleCtx = particleCanvas.getContext('2d');

const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;

canvas.width = COLS * BLOCK_SIZE;
canvas.height = ROWS * BLOCK_SIZE;
nextCanvas.width = 6 * BLOCK_SIZE;
nextCanvas.height = 6 * BLOCK_SIZE;
particleCanvas.width = canvas.width;
particleCanvas.height = canvas.height;

// Tetromino shapes
const SHAPES = {
    I: [[1, 1, 1, 1]],
    O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1]],
    S: [[0, 1, 1], [1, 1, 0]],
    Z: [[1, 1, 0], [0, 1, 1]],
    J: [[1, 0, 0], [1, 1, 1]],
    L: [[0, 0, 1], [1, 1, 1]]
};

const COLORS = {
    I: '#00f0ff',
    O: '#ffff00',
    T: '#a020f0',
    S: '#00ff00',
    Z: '#ff0000',
    J: '#0000ff',
    L: '#ff8800'
};

// Game state
let board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
let score = 0;
let level = 1;
let lines = 0;
let gameOver = false;
let isPaused = false;
let currentPiece = null;
let nextPiece = null;
let dropCounter = 0;
let dropInterval = 1000;
let lastTime = 0;
let particles = [];

// Particle class
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 8;
        this.vy = (Math.random() - 0.5) * 8 - 2;
        this.life = 1.0;
        this.decay = Math.random() * 0.02 + 0.01;
        this.size = Math.random() * 4 + 2;
        this.color = color;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.2; // gravity
        this.life -= this.decay;
        return this.life > 0;
    }

    draw() {
        particleCtx.save();
        particleCtx.globalAlpha = this.life;
        particleCtx.fillStyle = this.color;
        particleCtx.shadowBlur = 15;
        particleCtx.shadowColor = this.color;
        particleCtx.beginPath();
        particleCtx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        particleCtx.fill();
        particleCtx.restore();
    }
}

// Create particles
function createParticles(x, y, color, count = 20) {
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(x * BLOCK_SIZE + BLOCK_SIZE / 2, y * BLOCK_SIZE + BLOCK_SIZE / 2, color));
    }
}

// Piece class
class Piece {
    constructor(type) {
        this.type = type;
        this.shape = SHAPES[type];
        this.color = COLORS[type];
        this.x = Math.floor(COLS / 2) - Math.floor(this.shape[0].length / 2);
        this.y = 0;
    }

    draw(context = ctx, offsetX = 0, offsetY = 0) {
        context.fillStyle = this.color;
        context.shadowBlur = 15;
        context.shadowColor = this.color;

        this.shape.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value) {
                    const drawX = (this.x + x + offsetX) * BLOCK_SIZE;
                    const drawY = (this.y + y + offsetY) * BLOCK_SIZE;

                    // Main block
                    context.fillRect(drawX + 1, drawY + 1, BLOCK_SIZE - 2, BLOCK_SIZE - 2);

                    // Highlight
                    const gradient = context.createLinearGradient(drawX, drawY, drawX + BLOCK_SIZE, drawY + BLOCK_SIZE);
                    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
                    gradient.addColorStop(1, 'rgba(0, 0, 0, 0.4)');
                    context.fillStyle = gradient;
                    context.fillRect(drawX + 1, drawY + 1, BLOCK_SIZE - 2, BLOCK_SIZE - 2);

                    context.fillStyle = this.color;
                }
            });
        });

        context.shadowBlur = 0;
    }

    drawGhost() {
        const ghostY = this.y;
        while (!this.collision(0, this.y - ghostY + 1)) {
            this.y++;
        }

        ctx.save();
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = this.color;

        this.shape.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value) {
                    const drawX = (this.x + x) * BLOCK_SIZE;
                    const drawY = (this.y + y) * BLOCK_SIZE;
                    ctx.strokeStyle = this.color;
                    ctx.lineWidth = 2;
                    ctx.strokeRect(drawX + 2, drawY + 2, BLOCK_SIZE - 4, BLOCK_SIZE - 4);
                }
            });
        });

        ctx.restore();
        this.y = ghostY;
    }

    move(dx, dy) {
        this.x += dx;
        this.y += dy;
        if (this.collision(0, 0)) {
            this.x -= dx;
            this.y -= dy;
            return false;
        }
        return true;
    }

    rotate() {
        const rotated = this.shape[0].map((_, i) =>
            this.shape.map(row => row[i]).reverse()
        );
        const previousShape = this.shape;
        this.shape = rotated;

        // Wall kick
        let offset = 0;
        while (this.collision(0, 0)) {
            this.x += offset;
            offset = -(offset + (offset > 0 ? 1 : -1));
            if (Math.abs(offset) > this.shape[0].length) {
                this.shape = previousShape;
                return;
            }
        }
    }

    collision(dx, dy) {
        for (let y = 0; y < this.shape.length; y++) {
            for (let x = 0; x < this.shape[y].length; x++) {
                if (this.shape[y][x]) {
                    const newX = this.x + x + dx;
                    const newY = this.y + y + dy;

                    if (newX < 0 || newX >= COLS || newY >= ROWS) {
                        return true;
                    }

                    if (newY >= 0 && board[newY][newX]) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    lock() {
        this.shape.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value) {
                    if (this.y + y >= 0) {
                        board[this.y + y][this.x + x] = this.color;
                        createParticles(this.x + x, this.y + y, this.color, 5);
                    }
                }
            });
        });
    }
}

// Create random piece
function createPiece() {
    const types = Object.keys(SHAPES);
    const type = types[Math.floor(Math.random() * types.length)];
    return new Piece(type);
}

// Clear lines
function clearLines() {
    let linesCleared = 0;

    for (let y = ROWS - 1; y >= 0; y--) {
        if (board[y].every(cell => cell !== 0)) {
            // Create particles for cleared line
            for (let x = 0; x < COLS; x++) {
                createParticles(x, y, board[y][x], 15);
            }

            board.splice(y, 1);
            board.unshift(Array(COLS).fill(0));
            linesCleared++;
            y++;
        }
    }

    if (linesCleared > 0) {
        lines += linesCleared;
        score += [0, 100, 300, 500, 800][linesCleared] * level;
        level = Math.floor(lines / 10) + 1;
        dropInterval = Math.max(100, 1000 - (level - 1) * 50);
        updateUI();
    }
}

// Draw board
function drawBoard() {
    ctx.fillStyle = 'rgba(10, 10, 31, 0.8)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Grid
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.1)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
        ctx.beginPath();
        ctx.moveTo(x * BLOCK_SIZE, 0);
        ctx.lineTo(x * BLOCK_SIZE, canvas.height);
        ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
        ctx.beginPath();
        ctx.moveTo(0, y * BLOCK_SIZE);
        ctx.lineTo(canvas.width, y * BLOCK_SIZE);
        ctx.stroke();
    }

    // Draw locked blocks
    board.forEach((row, y) => {
        row.forEach((color, x) => {
            if (color) {
                ctx.fillStyle = color;
                ctx.shadowBlur = 15;
                ctx.shadowColor = color;
                ctx.fillRect(x * BLOCK_SIZE + 1, y * BLOCK_SIZE + 1, BLOCK_SIZE - 2, BLOCK_SIZE - 2);

                const gradient = ctx.createLinearGradient(
                    x * BLOCK_SIZE, y * BLOCK_SIZE,
                    x * BLOCK_SIZE + BLOCK_SIZE, y * BLOCK_SIZE + BLOCK_SIZE
                );
                gradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
                gradient.addColorStop(1, 'rgba(0, 0, 0, 0.4)');
                ctx.fillStyle = gradient;
                ctx.fillRect(x * BLOCK_SIZE + 1, y * BLOCK_SIZE + 1, BLOCK_SIZE - 2, BLOCK_SIZE - 2);
            }
        });
    });

    ctx.shadowBlur = 0;
}

// Draw next piece
function drawNextPiece() {
    nextCtx.fillStyle = 'rgba(10, 10, 31, 0.8)';
    nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);

    if (nextPiece) {
        const offsetX = Math.floor((6 - nextPiece.shape[0].length) / 2);
        const offsetY = Math.floor((6 - nextPiece.shape.length) / 2);

        nextPiece.draw(nextCtx, offsetX - nextPiece.x, offsetY - nextPiece.y);
    }
}

// Update UI
function updateUI() {
    document.getElementById('score').textContent = score;
    document.getElementById('level').textContent = level;
    document.getElementById('lines').textContent = lines;
}

// Update particles
function updateParticles() {
    particleCtx.clearRect(0, 0, particleCanvas.width, particleCanvas.height);
    particles = particles.filter(particle => {
        if (particle.update()) {
            particle.draw();
            return true;
        }
        return false;
    });
}

// Game loop
function gameLoop(time = 0) {
    if (gameOver || isPaused) {
        requestAnimationFrame(gameLoop);
        return;
    }

    const deltaTime = time - lastTime;
    lastTime = time;
    dropCounter += deltaTime;

    if (dropCounter > dropInterval) {
        if (!currentPiece.move(0, 1)) {
            currentPiece.lock();
            clearLines();
            currentPiece = nextPiece;
            nextPiece = createPiece();

            if (currentPiece.collision(0, 0)) {
                gameOver = true;
                document.getElementById('gameOver').classList.add('show');
                document.getElementById('finalScore').textContent = score;
            }
        }
        dropCounter = 0;
    }

    drawBoard();
    if (currentPiece) {
        currentPiece.drawGhost();
        currentPiece.draw();
    }
    drawNextPiece();
    updateParticles();

    requestAnimationFrame(gameLoop);
}

// Controls
document.addEventListener('keydown', (e) => {
    if (gameOver) return;

    switch (e.key) {
        case 'ArrowLeft':
            e.preventDefault();
            currentPiece.move(-1, 0);
            break;
        case 'ArrowRight':
            e.preventDefault();
            currentPiece.move(1, 0);
            break;
        case 'ArrowDown':
            e.preventDefault();
            if (currentPiece.move(0, 1)) {
                score += 1;
                updateUI();
            }
            break;
        case 'ArrowUp':
            e.preventDefault();
            currentPiece.rotate();
            break;
        case ' ':
            e.preventDefault();
            while (currentPiece.move(0, 1)) {
                score += 2;
            }
            updateUI();
            dropCounter = dropInterval;
            break;
        case 'p':
        case 'P':
            e.preventDefault();
            isPaused = !isPaused;
            break;
    }
});

// Restart button
document.getElementById('restartBtn').addEventListener('click', () => {
    location.reload();
});

// Initialize game
function init() {
    currentPiece = createPiece();
    nextPiece = createPiece();
    updateUI();
    gameLoop();
}

init();
