<?php
include 'db.php';
session_start();

header("Content-Type: application/json");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE");
header("Access-Control-Allow-Headers: Content-Type");

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';

// --- User Authentication ---
if ($action === 'register' && $method === 'POST') {
    $input = json_decode(file_get_contents("php://input"), true);
    $username = $input['username'];
    $password = password_hash($input['password'], PASSWORD_BCRYPT);

    $stmt = $conn->prepare("INSERT INTO users (username, password) VALUES (?, ?)");
    $stmt->bind_param("ss", $username, $password);
    if ($stmt->execute()) {
        echo json_encode(["success" => true]);
    } else {
        echo json_encode(["success" => false, "message" => "Username already exists."]);
    }
    exit;
}

if ($action === 'login' && $method === 'POST') {
    $input = json_decode(file_get_contents("php://input"), true);
    $username = $input['username'];
    $password = $input['password'];
    
    $stmt = $conn->prepare("SELECT id, password FROM users WHERE username = ?");
    $stmt->bind_param("s", $username);
    $stmt->execute();
    $result = $stmt->get_result();
    if ($user = $result->fetch_assoc()) {
        if (password_verify($password, $user['password'])) {
            $_SESSION['user_id'] = $user['id'];
            $_SESSION['username'] = $username;
            echo json_encode(["success" => true, "username" => $username]);
        } else {
            echo json_encode(["success" => false, "message" => "Invalid credentials"]);
        }
    } else {
        echo json_encode(["success" => false, "message" => "Invalid credentials"]);
    }
    exit;
}

if ($action === 'logout') {
    session_destroy();
    echo json_encode(["success" => true]);
    exit;
}

if ($action === 'check_session') {
    if (isset($_SESSION['user_id'])) {
        echo json_encode(["loggedIn" => true, "username" => $_SESSION['username']]);
    } else {
        echo json_encode(["loggedIn" => false]);
    }
    exit;
}

if ($action === 'forgot_password' && $method === 'POST') {
    $input = json_decode(file_get_contents("php://input"), true);
    $username = $input['username'];

    $stmt = $conn->prepare("SELECT id FROM users WHERE username = ?");
    $stmt->bind_param("s", $username);
    $stmt->execute();
    $result = $stmt->get_result();

    if ($user = $result->fetch_assoc()) {
        $user_id = $user['id'];
        $token = bin2hex(random_bytes(32));
        $token_hash = hash('sha256', $token);
        $expires_at = date('Y-m-d H:i:s', strtotime('+1 hour'));

        $stmt = $conn->prepare("INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)");
        $stmt->bind_param("iss", $user_id, $token_hash, $expires_at);
        $stmt->execute();

        // --- Email Sending Simulation ---
        // In a real application, you would use a library like PHPMailer to send an email.
        // For this demo, we will return the link in the response.
        $reset_link = "http://localhost/traker/reset-password.html?token=" . $token;
        // $email_body = "Click here to reset your password: " . $reset_link;
        // mail($user_email, "Password Reset for FINTRACK", $email_body);

        echo json_encode(["success" => true, "reset_link" => $reset_link]); // DEMO ONLY
    } else {
        // Respond with success even if user not found to prevent username enumeration
        echo json_encode(["success" => true]);
    }
    exit;
}

if ($action === 'reset_password' && $method === 'POST') {
    $input = json_decode(file_get_contents("php://input"), true);
    $token = $input['token'];
    $password = $input['password'];
    $token_hash = hash('sha256', $token);

    $stmt = $conn->prepare("SELECT * FROM password_resets WHERE token_hash = ? AND expires_at > NOW()");
    $stmt->bind_param("s", $token_hash);
    $stmt->execute();
    $result = $stmt->get_result();

    if ($reset = $result->fetch_assoc()) {
        $user_id = $reset['user_id'];
        $new_password_hash = password_hash($password, PASSWORD_BCRYPT);

        // Update user's password
        $stmt = $conn->prepare("UPDATE users SET password = ? WHERE id = ?");
        $stmt->bind_param("si", $new_password_hash, $user_id);
        $stmt->execute();

        // Delete the token so it can't be reused
        $stmt = $conn->prepare("DELETE FROM password_resets WHERE id = ?");
        $stmt->bind_param("i", $reset['id']);
        $stmt->execute();

        echo json_encode(["success" => true]);
    } else {
        echo json_encode(["success" => false, "message" => "Invalid or expired token."]);
    }
    exit;
}

// --- Protected Transaction API ---
// All routes below require a user to be logged in.
if (!isset($_SESSION['user_id'])) {
    http_response_code(401); // Unauthorized
    echo json_encode(["error" => "Authentication required."]);
    exit;
}
$user_id = $_SESSION['user_id'];

switch ($action) {
    case 'goals':
        if ($method === 'GET') {
            $stmt = $conn->prepare("SELECT * FROM goals WHERE user_id = ? ORDER BY target_date ASC, id DESC");
            $stmt->bind_param("i", $user_id);
            $stmt->execute();
            $res = $stmt->get_result();
            $data = [];
            while ($row = $res->fetch_assoc()) $data[] = $row;
            echo json_encode($data);
        } elseif ($method === 'POST') {
            $input = json_decode(file_get_contents("php://input"), true);
            $stmt = $conn->prepare("INSERT INTO goals (user_id, goal_name, target_amount, current_amount, target_date) VALUES (?, ?, ?, ?, ?)");
            $stmt->bind_param("isdds", $user_id, $input['goal_name'], $input['target_amount'], $input['current_amount'], $input['target_date']);
            $stmt->execute();
            $new_id = $conn->insert_id;
            
            $stmt = $conn->prepare("SELECT * FROM goals WHERE id = ?");
            $stmt->bind_param("i", $new_id);
            $stmt->execute();
            echo json_encode($stmt->get_result()->fetch_assoc());
        } elseif ($method === 'PUT') {
            $id = intval($_GET['id']);
            $input = json_decode(file_get_contents("php://input"), true);
            $stmt = $conn->prepare("UPDATE goals SET goal_name=?, target_amount=?, current_amount=?, target_date=? WHERE id=? AND user_id=?");
            $stmt->bind_param("sddsii", $input['goal_name'], $input['target_amount'], $input['current_amount'], $input['target_date'], $id, $user_id);
            $stmt->execute();
            
            $stmt = $conn->prepare("SELECT * FROM goals WHERE id = ?");
            $stmt->bind_param("i", $id);
            $stmt->execute();
            echo json_encode($stmt->get_result()->fetch_assoc());
        } elseif ($method === 'DELETE') {
            $id = intval($_GET['id']);
            $stmt = $conn->prepare("DELETE FROM goals WHERE id = ? AND user_id = ?");
            $stmt->bind_param("ii", $id, $user_id);
            $stmt->execute();
            echo json_encode(["success" => $stmt->affected_rows > 0]);
        }
        break;

    case 'transactions':
        if ($method === 'GET') {
            $stmt = $conn->prepare("SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC, id DESC");
            $stmt->bind_param("i", $user_id);
            $stmt->execute();
            $res = $stmt->get_result();
            $data = [];
            while ($row = $res->fetch_assoc()) $data[] = $row;
            echo json_encode($data);
        } elseif ($method === 'POST') {
            $input = json_decode(file_get_contents("php://input"), true);
            if (empty($input['description']) || !isset($input['amount']) || empty($input['type'])) {
                http_response_code(400);
                echo json_encode(["error" => "Missing required fields."]);
                exit;
            }
            $stmt = $conn->prepare("INSERT INTO transactions (description, amount, type, category, date, user_id) VALUES (?, ?, ?, ?, ?, ?)");
            $stmt->bind_param("sdsssi", $input['description'], $input['amount'], $input['type'], $input['category'], $input['date'], $user_id);
            $stmt->execute();
            $new_id = $conn->insert_id;

            // Automatically update goal if category matches
            if (!empty($input['category'])) {
                $update_goal_stmt = $conn->prepare("UPDATE goals SET current_amount = current_amount + ? WHERE user_id = ? AND goal_name = ?");
                $update_goal_stmt->bind_param("dis", $input['amount'], $user_id, $input['category']);
                $update_goal_stmt->execute();
            }
            // End of goal update

            $stmt = $conn->prepare("SELECT * FROM transactions WHERE id = ? AND user_id = ?");
            $stmt->bind_param("ii", $new_id, $user_id);
            $stmt->execute();
            echo json_encode($stmt->get_result()->fetch_assoc());
        } elseif ($method === 'PUT') {
            $id = intval($_GET['id']);
            $input = json_decode(file_get_contents("php://input"), true);

            // Before updating, get old transaction to adjust goal if category/amount changes
            $old_tx_stmt = $conn->prepare("SELECT amount, category FROM transactions WHERE id = ? AND user_id = ?");
            $old_tx_stmt->bind_param("ii", $id, $user_id);
            $old_tx_stmt->execute();
            $old_tx = $old_tx_stmt->get_result()->fetch_assoc();

            if ($old_tx && !empty($old_tx['category'])) {
                // Subtract old amount from its goal
                $update_goal_stmt = $conn->prepare("UPDATE goals SET current_amount = current_amount - ? WHERE user_id = ? AND goal_name = ?");
                $update_goal_stmt->bind_param("dis", $old_tx['amount'], $user_id, $old_tx['category']);
                $update_goal_stmt->execute();
            }
            // End of goal adjustment

            $stmt = $conn->prepare("UPDATE transactions SET description=?, amount=?, type=?, category=?, date=? WHERE id=? AND user_id=?");
            $stmt->bind_param("sdsssii", $input['description'], $input['amount'], $input['type'], $input['category'], $input['date'], $id, $user_id);
            $stmt->execute();

            // Add new amount to its goal
            if (!empty($input['category'])) {
                $update_goal_stmt = $conn->prepare("UPDATE goals SET current_amount = current_amount + ? WHERE user_id = ? AND goal_name = ?");
                $update_goal_stmt->bind_param("dis", $input['amount'], $user_id, $input['category']);
                $update_goal_stmt->execute();
            }

            $stmt = $conn->prepare("SELECT * FROM transactions WHERE id = ? AND user_id = ?");
            $stmt->bind_param("ii", $id, $user_id);
            $stmt->execute();
            echo json_encode($stmt->get_result()->fetch_assoc());
        } elseif ($method === 'DELETE') {
            if (isset($_GET['id'])) {
                $id = intval($_GET['id']);

                // Before deleting, get transaction to adjust goal
                $tx_stmt = $conn->prepare("SELECT amount, category FROM transactions WHERE id = ? AND user_id = ?");
                $tx_stmt->bind_param("ii", $id, $user_id);
                $tx_stmt->execute();
                $tx = $tx_stmt->get_result()->fetch_assoc();

                if ($tx && !empty($tx['category'])) {
                    // Subtract amount from its goal
                    $update_goal_stmt = $conn->prepare("UPDATE goals SET current_amount = current_amount - ? WHERE user_id = ? AND goal_name = ?");
                    $update_goal_stmt->bind_param("dis", $tx['amount'], $user_id, $tx['category']);
                    $update_goal_stmt->execute();
                }

                $stmt = $conn->prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?");
                $stmt->bind_param("ii", $id, $user_id);
                $stmt->execute();
                echo json_encode(["success" => $stmt->affected_rows > 0, "id" => $id]);
            } else { // Clear all for user
                $stmt = $conn->prepare("DELETE FROM transactions WHERE user_id = ?");
                $stmt->bind_param("i", $user_id);
                $stmt->execute();
                echo json_encode(["success" => true]);
            }
        }
        break;
}

?>
