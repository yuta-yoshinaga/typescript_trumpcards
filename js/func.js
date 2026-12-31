var blackJack = new BlackJack();
var storage = localStorage;

// The menu is the list of themes. scripts/build-libraries.sh reads it too.
function isTheme(theme) {
    return $('#theme input').get().some(function (input) { return input.value === theme; });
}

function checkTheme(theme) {
    $('#theme input').each(function () { this.checked = this.value === theme; });
}

function applyTheme(theme) {
    $('#theme_css').attr('href', './dst/lib/theme/' + encodeURIComponent(theme.toLowerCase()) + '/bootstrap.min.css');
}

$(document).ready(function () {
    var saved = storage.getItem('blackJack');
    var theme = 'Darkly';
    if (saved != null) {
        try {
            var storedTheme = JSON.parse(saved).theme;
            // Bootswatch 5 replaced these two themes.
            if (storedTheme === 'Paper') storedTheme = 'Materia';
            if (storedTheme === 'Readable') storedTheme = 'Litera';
            if (isTheme(storedTheme)) theme = storedTheme;
        } catch (error) {
            theme = 'Darkly';
        }
    }
    blackJack.setTheme(theme);
    applyTheme(theme);
    checkTheme(theme);
    if (saved == null) storage.setItem('blackJack', JSON.stringify(blackJack));

    setUi();
    $('.btn_field').on('click', '.reset', function () {
        blackJack.gameInit();
        setUi();
    });
    $('.btn_field').on('click', '.hit', function () {
        blackJack.playerHit();
        setUi();
    });
    $('.btn_field').on('click', '.stand', function () {
        blackJack.playerStand();
        setUi();
    });

    $('#defaultTheme').on('click', function () {
        checkTheme('Darkly');
    });
    $('#applyTheme').on('click', function () {
        var selected = $('#theme input:checked').val();
        blackJack.setTheme(selected);
        applyTheme(selected);
        storage.setItem('blackJack', JSON.stringify(blackJack));
    });
    // Closing without applying drops the choice.
    $('#appMenuModal').on('hidden.bs.modal', function () {
        checkTheme(blackJack.getTheme());
    });
});

function setUi() {
    $('.trumpcards_field').empty();
    var dc = blackJack.getDealerCards();
    var dcc = blackJack.getDealerCardsCnt();
    var addEle = '<div><h3 class="hand-title">ディーラー手札</h3>';
    addEle += '<h3 class="hand-title">スコア ' + (blackJack.getGameEndFlag() ? blackJack.getScore(dc,dcc) : '') + '</h3><div class="row">';
    for (var i = 0; i < dcc; i++) {
        if (i == 0 || blackJack.getGameEndFlag()) {
            addEle += '<div class="col-3"><img class="img-fluid" alt="" src="' + getImagePath(dc[i]) + '"></div>';
        } else {
            addEle += '<div class="col-3"><img class="img-fluid" alt="" src="./images/z01.png"></div>';
        }
    }
    addEle += '</div></div>';
    $('.trumpcards_field').append(addEle);

    var pc = blackJack.getPlayerCards();
    var pcc = blackJack.getPlayerCardsCnt();
    addEle = '<div><h3 class="hand-title">プレイヤー手札</h3>';
    addEle += '<h3 class="hand-title">スコア ' + blackJack.getScore(pc,pcc) + '</h3><div class="row">';
    for (var j = 0; j < pcc; j++) {
        addEle += '<div class="col-3"><img class="img-fluid" alt="" src="' + getImagePath(pc[j]) + '"></div>';
    }
    addEle += '</div></div>';
    $('.trumpcards_field').append(addEle);

    if (blackJack.getGameEndFlag()) {
        if (blackJack.gameJudgment() == 1) {
            alert('あなたの勝ちです。');
        } else if (blackJack.gameJudgment() == 0) {
            alert('引き分けです。');
        } else {
            alert('あなたの負けです。');
        }
    }
}

function getImagePath(card) {
    var resImage = './images/';
    if (card.getType() == DEF_CARD_TYPE_SPADE) {
        resImage += 's';
    } else if (card.getType() == DEF_CARD_TYPE_CLOVER) {
        resImage += 'c';
    } else if (card.getType() == DEF_CARD_TYPE_HEART) {
        resImage += 'h';
    } else if (card.getType() == DEF_CARD_TYPE_DIAMOND) {
        resImage += 'd';
    }
    resImage += String(zeroPadding(card.getValue(),2)) + '.png';
    return resImage;
}

function zeroPadding(num,length) {
    return ('0000000000' + num).slice(-length);
}
