param(
    [Parameter(ValueFromRemainingArguments=$true)]
    [string[]]$Args
)

aider --model deepseek/deepseek-chat @Args
