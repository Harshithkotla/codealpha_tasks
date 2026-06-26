const screen = document.getElementById("screen");
const buttons = document.querySelectorAll("button");

let expression = "";

function updateScreen() {
    screen.value = expression || "0";
}

function calculate() {
    try {
        expression = eval(expression).toString();

        if (expression === "Infinity" || expression === "NaN") {
            expression = "";
            screen.value = "Error";
            return;
        }

        updateScreen();

    } catch {
        expression = "";
        screen.value = "Error";
    }
}

function handleInput(value) {

    if (value === "AC") {
        expression = "";
    }

    else if (value === "DEL") {
        expression = expression.slice(0, -1);
    }

    else if (value === "=") {
        calculate();
        return;
    }

    else {

        const operators = ["+", "-", "*", "/", "%"];
        const lastChar = expression.slice(-1);

        if (
            operators.includes(value) &&
            operators.includes(lastChar)
        ) {
            expression = expression.slice(0, -1) + value;
        }

        else if (value === ".") {

            let currentNumber = expression.split(/[+\-*/%]/).pop();

            if (!currentNumber.includes(".")) {
                expression += value;
            }
        }

        else {
            expression += value;
        }
    }

    updateScreen();
}

// Button clicks
buttons.forEach(button => {

    button.addEventListener("click", () => {

        handleInput(button.dataset.value);

    });

});

// Keyboard support
document.addEventListener("keydown", (e) => {

    const key = e.key;

    if (
        (key >= "0" && key <= "9") ||
        ["+", "-", "*", "/", "%", "."].includes(key)
    ) {

        handleInput(key);

    }

    else if (key === "Enter") {

        e.preventDefault();
        handleInput("=");

    }

    else if (key === "Backspace") {

        handleInput("DEL");

    }

    else if (key === "Escape") {

        handleInput("AC");

    }

});